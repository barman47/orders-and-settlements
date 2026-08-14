# Orders and Settlements

Create orders with line items, record full or partial payments against them, and track what is
still owed.

**Live URL:** _TODO — add the deployed link here and in the submission email._

- API: Express 5 + Mongoose (TypeScript), all routes under `/api/v1`
- Client: React 19 + TanStack Router + TanStack Query + MUI (Vite)

---

## Prerequisites

- **Node 22+** and npm
- **MongoDB running as a replica set.** A single member is enough. This is not optional:
  recording a payment opens a transaction, and a standalone `mongod` rejects it with
  `Transaction numbers are only allowed on a replica set member or mongos`. MongoDB Atlas is a
  replica set already; a local `mongod` started without `--replSet` is not.
- Docker, only if you would rather not install MongoDB locally.

## Setup

```bash
git clone <repo> && cd orders-and-settlements
npm install
npm install --prefix client
```

Create `.env` in the project root:

| Variable | Example | Notes |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `NODE_ENV` | `development` | `production` makes the auth cookie `Secure; SameSite=None`, which needs HTTPS |
| `MONGO_URI` | `mongodb://localhost:27018/orders-and-settlements?replicaSet=rs0` | Must point at a replica set |
| `CLIENT_URL` | `http://localhost:3000` | Origin allowed by CORS. Only needed when the client is served from a different origin than the API — leave it unset for the single-container deployment |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | |
| `JWT_SECRET` | _(random string)_ | |
| `JWT_EXPIRE` | `900000` | **Milliseconds**, passed straight to the cookie `maxAge`. Short by design — see Sessions |
| `REFRESH_TOKEN_SECRET` | _(random string)_ | Peppers the stored refresh-token hashes |
| `REFRESH_TOKEN_EXPIRE` | `604800000` | **Milliseconds**, like `JWT_EXPIRE` |

`client/.env` needs only `VITE_API=http://localhost:4000`, which the Vite dev proxy targets.

### Getting a replica set

Either use Atlas, or start one with the compose file in this repo:

```bash
docker compose up -d mongo      # single-node replica set on 27018, initiates itself
```

It publishes **27018** so a MongoDB you already have on 27017 is left alone.

## Running

```bash
npm run dev        # API on :4000 and client on :3000 together
npm run server     # API only
npm run build && npm start   # compiled API
```

Whole stack in Docker instead:

```bash
docker compose up --build                                     # app on http://localhost:8080
docker compose -f docker-compose.yml -f docker-compose.dev.yml up   # same, with hot reload
```

## Deployment (Google Cloud Run)

Client and API deploy as **one container on one origin**. Express serves the built client and
answers `/api/v1` itself (`AppServer.clientMiddleware`), which is why the client's API calls are
relative and need no per-environment base URL — and why the access token stays a first-party
cookie, with no CORS and no third-party-cookie blocking to work around.

The `Dockerfile` builds both halves and ships neither toolchain: one stage compiles the API with
`tsc`, another runs `vite build`, and the runtime stage copies `build/` and `client/dist` onto a
`node:22-alpine` image with production dependencies only.

Run the production shape locally first — same server, same static files, no container:

```bash
npm run build:all && npm start        # http://localhost:4000 serves the client and the API
```

### Deploying

```bash
gcloud run deploy orders-and-settlements \
  --source . \
  --region europe-west2 \
  --allow-unauthenticated \
  --set-env-vars NODE_ENV=production,JWT_EXPIRE=900000,REFRESH_TOKEN_EXPIRE=604800000 \
  --set-secrets MONGO_URI=mongo-uri:latest,JWT_SECRET=jwt-secret:latest,REFRESH_TOKEN_SECRET=refresh-secret:latest
```

Secrets belong in Secret Manager rather than `--set-env-vars`:

```bash
printf '%s' 'mongodb+srv://…' | gcloud secrets create mongo-uri --data-file=-
printf '%s' "$(openssl rand -hex 32)" | gcloud secrets create jwt-secret --data-file=-
printf '%s' "$(openssl rand -hex 32)" | gcloud secrets create refresh-secret --data-file=-
```

Notes that matter on Cloud Run specifically:

- **`PORT` is injected** (8080) and `src/config.ts` reads it. Do not set it yourself.
- **`NODE_ENV=production` is required.** It is what makes the auth cookie `Secure; SameSite=None`;
  without it the browser drops the cookie over HTTPS and every request looks unauthenticated.
- **`CLIENT_URL` can be left unset.** There is no cross-origin request to allow, and CORS is
  configured to send no allow-origin header at all when it is empty.
- **`trust proxy` is on**, so `req.ip` and `req.protocol` reflect the caller rather than Google's
  front end.
- **Atlas must accept Cloud Run's egress.** Its outbound addresses are not fixed, so either allow
  `0.0.0.0/0` in Atlas Network Access (the database still requires credentials) or attach a VPC
  connector with Cloud NAT and allowlist that static IP. Atlas is a replica set already, which the
  payment transactions require.
- **Cold starts** hit the Mongo handshake as well as Node's boot. `--min-instances=1` avoids it if
  the reviewer's first click should be quick.

To give a reviewer something to look at, point `MONGO_URI` at the deployed database locally and run
the seed below — it refuses to run with `NODE_ENV=production` set, which is deliberate.

## Seeding

```bash
npm run seed
```

Fills the database pointed at by `MONGO_URI` with one account — **test@example.com / Password123** —
and 320 orders across every status, with 360-odd payments against them:

| Orders | Shape |
| --- | --- |
| 80 | Pending, due in the next few months, nothing paid |
| 70 | Partially paid, still within their due date |
| 90 | Paid in full — the instalments sum to exactly the total |
| 50 | Overdue: past their due date with part of the balance paid |
| 30 | Past their due date with nothing paid — stored `pending`, displayed overdue |

That last group is deliberate: it is the case the status filter has to special-case, so it is worth
having in the data. Statuses are written by `orderService.updateOrderStatus`, the same function the
API uses, so seeded data cannot disagree with the rules the app enforces. `createdAt` is spread over
the past year to give the CSV export a range to filter on, and no payment is dated before its order
or in the future.

320 is past `MAX_ORDERS_LIMIT`, so the paging has something to page. The data is drawn from a fixed
seed, so every run produces the same set.

Re-running replaces that account's orders and payments rather than adding a second set; nothing
belonging to any other user is touched, and the script refuses to run when `NODE_ENV=production`.

## Testing

```bash
npm test          # single run
npm run test:watch
```

Jest + ts-jest, with `mongodb-memory-server` providing a real MongoDB for the suite, so the
tests exercise the actual Mongoose schema rather than a mock — validation, the bcrypt
`pre('save')` hook, email normalisation and the unique index all run for real. The database is
cleared between tests, and `tests/setup-env.ts` pins `NODE_ENV`/`JWT_SECRET`, so the suite does
not depend on a developer's local `.env`.

> First run downloads a MongoDB binary (~100 MB) and is noticeably slower than later runs.

The client has its own suite (Vitest + Testing Library):

```bash
npm test --prefix client
npm run typecheck --prefix client
```

---

## API overview

Every route is under `/api/v1`. Everything except the two auth routes requires the `accessToken`
cookie, which is **httpOnly** and set by the API — it is never returned in a response body, so
requests must be sent with credentials.

| Method | Path | Body | Purpose |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | `{ email, password, confirmPassword }` | Create an account, sets the cookie |
| `POST` | `/auth/login` | `{ email, password }` | Sign in, sets the cookie |
| `POST` | `/auth/logout` | — | Clears both cookies and revokes the refresh token |
| `POST` | `/auth/refresh` | — | Trades a refresh token for a new access token |
| `GET` | `/auth/me` | — | The signed-in user, or 401 |
| `POST` | `/orders` | `{ customer, dueDate, lineItems[] }` | Create an order |
| `GET` | `/orders` | — | List the caller's orders with their payments; `?status=` filters, `?page=&limit=` pages |
| `GET` | `/orders/export` | — | Orders created in `?from=&to=`, each with its payments |
| `GET` | `/orders/:id` | — | One order |
| `PATCH` | `/orders/:id` | `{ customer, dueDate, lineItems[] }` | Edit an order |
| `DELETE` | `/orders/:id` | — | Delete an order **and its payments** |
| `POST` | `/payments` | `{ orderId, amount, date?, note? }` | Record a payment |
| `GET` | `/payments/:orderId` | — | Payment history for one order |

`GET /auth/me` reads the user back from the database rather than trusting the token payload, so a
token that outlives its account answers 401. `POST /auth/logout` is deliberately **not**
authenticated: clearing a cookie that has already expired should be quiet rather than answer 401,
and the only cookie it can clear is the caller's own.

A line item is `{ description, quantity, unitPrice }`. `subTotal` and `total` are **never accepted
from a client** — `OrderSchema.pre('validate')` recomputes them from the line items on every write.
`status`, `user` and the totals are likewise rejected on `PATCH`.

Successes share one envelope:

```json
{ "success": true, "data": { }, "msg": "Order created successfully", "count": 3 }
```

So do failures, with field errors sitting beside the message under the same key:

```json
{ "success": false, "errors": { "msg": "Invalid order data", "customer": "Order customer is required" } }
```

`errors.lineItems` is an array with one entry per line item, so a client can put each message on
the row it belongs to.

### Paging the order list

`GET /orders` is paged. `page` defaults to 1 and `limit` to 20, and a `limit` above 100 is rejected
rather than quietly clamped, so a caller is never silently given something other than what it asked
for. A page past the end is an empty list, not an error.

```json
{
  "success": true,
  "data": [ ],
  "count": 20,
  "pagination": {
    "total": 320,
    "totalPages": 16,
    "currentPage": 2,
    "next": { "page": 3, "limit": 20 },
    "previous": { "page": 1, "limit": 20 }
  }
}
```

`count` is the size of this page; `pagination.total` is the size of the whole matched set. `next`
and `previous` are absent at the ends rather than null, so their presence is the answer to whether
there is another page.

The count comes from the same `$facet` as the page, so the two are computed over one matched set
and cannot disagree — a filtered list reports the filtered total, not the account total. Ordering
is server-side (`dueDate`, then `_id` to break ties): paging without a total order lets an order
appear on two pages or none.

---

## Status derivation rules

| Status | Condition |
| --- | --- |
| `pending` | No payments recorded |
| `partially_paid` | Some payment recorded, less than the order total |
| `paid` | Payments equal the order total |
| `overdue` | Past the due date and not fully paid |

The stored `status` is recomputed **only when a payment is recorded** (`orderService.updateOrderStatus`,
called from `paymentService.makePayment`). Everything else follows from that one fact.

### Edge cases

**An order that was overdue but is now fully paid becomes `paid`.** Settlement wins over the due
date — the balance reaching zero is checked before the due date is considered, and no later read
re-marks it overdue. A late payment is still a payment.

**An order with no payments at all never becomes `overdue` in the database.** Nothing recomputes
its status, so it stays `pending` however late it gets. Both clients compensate by deriving the
displayed status from the due date (`client/src/utils/orderSummary.ts`), and `GET /orders?status=`
does the same in its query rather than filtering on the stored column — otherwise
`?status=overdue` would return nothing at all for exactly the orders that most need chasing.

`GET /orders` joins each order's payments in the same aggregation, so a client can work out what
is paid and what is due from one response rather than a request per row.

That means **the stored status and the displayed status can differ**, deliberately. A background
job that swept lapsed orders into `overdue`, or a Mongoose virtual, would remove the divergence;
neither is implemented.

**An order stored as `overdue` whose due date is later moved forward** still displays and filters
as overdue, because the stored value is honoured when the date no longer implies it.

---

## Order editability after the first payment

Orders **stay editable while partially paid, and become read-only once fully paid.**

A `PATCH` against a `paid` order is refused with `409 Order already fully paid for`
(`orderService.updateOrder`). The client mirrors this: the Edit button is disabled on a settled
order, and `/orders/:id/edit` shows an explanation rather than a form. The API is the enforcement;
the UI is only saving a round trip.

The reasoning is that a partially paid order is still a live negotiation — a line item can be
added or a quantity corrected while money is still owed — whereas a settled order is a historical
record.

### An edit cannot shrink an order below what has been paid

Editing a *partially* paid order is constrained by its payments, or the same edit would create the
over-payment that recording a payment is careful to prevent. On an order totalling 125 with 100
paid, replacing the line items with a 50 total is refused:

```json
{ "success": false, "errors": {
    "msg": "Order total cannot be less than the payments already recorded",
    "lineItems": "Order total 50 is less than the 100 already paid" } }
```

Reducing it to exactly 100 is allowed, and **settles the order**: a changed total is run back
through the same status derivation a payment uses, so it becomes `paid` — and therefore read-only
from that point. Raising the total leaves it `partially_paid`, and moving the due date into the
past while a balance remains makes it `overdue`.

An order with **no** payments is never restated this way. `pending` is not a state the
payment-driven derivation produces, so an unpaid order is edited without touching its status.

---

## Exporting to CSV

`GET /orders/export?from=YYYY-MM-DD&to=YYYY-MM-DD` returns the orders **created** in the range,
each with the payments recorded against it. Both bounds are required — an export is for a stated
period, and defaulting one end would produce a file nobody asked for — and both are inclusive whole
UTC days, so an order raised late on the last day is still in.

**The range applies to `createdAt`**, when the order was raised, which is the period an export
belongs to. It is not `dueDate`: an order raised in June but due in August belongs to June's
export. `createdAt` comes from `timestamps: true` and is listed in `SERVER_OWNED`, so a client
cannot set it.

The file carries both dates — `Created` as well as `Due date` — so the column the range filtered on
is visible in the output.

**The endpoint returns JSON, not a file.** The shape is useful to any caller, and turning it into
CSV is a presentation decision — so the client builds the file.

**The payments are joined in the database**, by a `$lookup` in
`orderService.getOrdersByCreatedAtRange`, so an export of any size is a single round trip. Two
things about that pipeline are easy to get wrong:

- `PaymentSchema` stores `orderId` as a **String** while `_id` is an **ObjectId**, so a plain
  `localField`/`foreignField` join matches nothing at all. The lookup converts with `$toString`.
- An aggregation pipeline is **not cast** the way a query is, so the owner in `$match` has to be a
  real `ObjectId` — a string silently returns no rows, which would look like an empty account
  rather than a bug.

The CSV is **one row per payment**, with the order repeated alongside each, which is the flat shape
a spreadsheet can filter and pivot. An order with no payments still gets a row, with the payment
columns empty, so nothing in the range goes unlisted. Amount paid and due are derived from the
payments rather than the stored status, so the file agrees with the dashboard.

Two details in `client/src/utils/csv.ts` worth knowing:

- **Values starting `=`, `+`, `-` or `@` are prefixed with an apostrophe.** A spreadsheet treats
  those as formulas, so a customer named `=cmd|...` would be executable on open.
- **The file is written with a BOM**, which is what makes Excel read it as UTF-8 rather than the
  local codepage.

---

## Sessions

Two cookies, both httpOnly.

| | Lifetime | Form | Revocable |
| --- | --- | --- | --- |
| `accessToken` | 15 minutes | JWT | No — it is trusted until it expires |
| `refreshToken` | 7 days | Opaque random string | Yes |

The access token is deliberately short-lived, because nothing can withdraw it once issued. The
refresh token is what makes that bearable: a client whose access token has expired trades it for a
new one without the user noticing.

**The refresh token is not a JWT.** It carries no claims and means nothing on its own — only the
row that matches it does. That is what makes it revocable, which a self-contained token cannot be
before it expires.

**Only a hash is stored**, an HMAC-SHA256 keyed with `REFRESH_TOKEN_SECRET`. A dump of the
`refreshtokens` collection is therefore not a set of working credentials: the pepper lives in the
environment, not the database. The row also carries an `expires` index, so Mongo sweeps dead
tokens itself.

**Every refresh rotates.** A token is good for exactly one refresh; using it revokes it and issues
a replacement.

**A token presented twice ends every session for that user.** Rotation means a second use can only
come from a copy, and there is no way to tell the thief from the victim — so both are signed out
and have to sign in again. Revoked rows are kept rather than deleted precisely so this can be
recognised.

Logging out revokes the stored token as well as clearing the cookies; clearing the cookie alone
would leave a token that still worked if it were replayed from elsewhere.

### On the client

An axios response interceptor (`client/src/utils/refreshInterceptor.ts`) meets a 401 with one
refresh attempt and a replay of the original request. Only if the refresh also fails does the 401
surface.

Two details it has to get right:

- **One refresh at a time.** A page fires several requests at once, and without single-flighting
  every one of them would race to rotate the same token — all but the first presenting a token
  already spent, which the API correctly reads as reuse and answers by ending every session. The
  interceptor shares one in-flight refresh between all of them.
- **No refresh on the auth routes themselves**, and no second attempt for a request that has
  already been replayed. Refreshing after a failed sign-in is nonsense; refreshing after a failed
  refresh is a loop.

---

## Concurrency

Two payments submitted at the same time cannot between them exceed the order total.

`paymentService.makePayment` runs inside a MongoDB transaction (`session.withTransaction`). Within
the session it re-reads that order's payments, recomputes the balance, and only then inserts the
payment and updates the order's status. The balance is therefore never read outside the same
transaction that writes against it.

What actually serialises two concurrent payments is the **write to the order document**: both
transactions update the same order's `status`, so MongoDB raises a write conflict, aborts one, and
`withTransaction` retries it. The retry re-runs the whole callback — including the balance check —
against the now-committed first payment, so the second either fits in the remaining balance or is
rejected with the amount that would.

This is why a replica set is a hard requirement rather than a nicety.

The cheap `payment.amount > order.total` guard before the transaction is only a fast path; the
authoritative check is the in-transaction one.

Deleting an order uses a transaction for the same reason. A payment has no meaning without the
order it pays for, so `DELETE /orders/:id` removes both — the order first, then its payments,
in one session. If the second half fails the first is rolled back, rather than leaving payments
pointing at an order that no longer exists. There is a test that forces exactly that failure and
asserts both survive.

---

## Indexes

Four indexes, each answering a query the app actually issues rather than a field that merely looks
searchable.

| Collection | Index | Serves |
| --- | --- | --- |
| `orders` | `{ user: 1, dueDate: 1, _id: 1 }` | The dashboard listing: one user's orders, soonest due date first, one page at a time |
| `orders` | `{ user: 1, status: 1, dueDate: 1, _id: 1 }` | The same listing filtered by status |
| `orders` | `{ user: 1, createdAt: 1 }` | The CSV export, which ranges over creation date |
| `payments` | `{ orderId: 1, date: 1 }` | Reading an order's payments, deleting them with it, and the join onto every listed order |

Two details are worth spelling out.

**`_id` is in the key because the sort tie-breaks on it.** `getOrders` sorts by
`{ dueDate: 1, _id: 1 }` — paging without a total order lets the same order appear on two pages or
none. An index ending at `dueDate` would leave that tie-break to a blocking in-memory SORT of the
whole match before the page is taken, which is also what eventually trips MongoDB's 100MB sort
limit. With `_id` in the index the page comes straight off the index scan.

**The status-filtered listing needs its own index** rather than reusing the first: `status` has to
sit ahead of `dueDate` for the equality to bound the scan, and once it does, the range and the sort
still come off the index in order.

`payments.{ orderId: 1, date: 1 }` is the one that matters most. The listing's `$lookup` runs once
per order on the page, so an unindexed join is paid twenty times over on every dashboard load; the
trailing `date` means the join's own `$sort: { date: 1 }` is satisfied by the index too.

`users.email` (unique) and the refresh-token indexes — `tokenHash` unique, `user`, and a TTL on
`expiresAt` — were already declared where those collections are defined.

A missing index changes no result, only the speed, so `tests/integration/indexes.test.ts` asserts
the query **plans**: that each shape above is served by the expected index, that none of them fall
back to an in-memory SORT, and that the payments join reports `collectionScans: 0`.

---

## Assumptions
- lineItems is a sub-schema because line items will most likely always be tied to their orders.
- Payment dates cannot be recorded for future dates. "Future" is measured against the end of the
  current **UTC day**, not the current instant — see `src/utils/isFutureDate.ts`, mirrored in
  `client/src/utils/isFutureDate.ts`.

  A `<input type="date">` sends `yyyy-mm-dd`, which parses to midnight UTC, so a naive
  `date > now` comparison looks correct but rejects a legitimate payment for anyone far enough
  east: at local `2026-08-14 01:00` in UTC+13 the browser sends `2026-08-14` while UTC now is
  still `2026-08-13 12:00`, and the payment just taken is refused as being in the future.
  Allowing the whole of the current UTC day avoids that while still refusing any genuinely later
  date. The trade-off is that a timestamp a few hours ahead but within today is accepted, which
  seemed the right way round while the field's granularity is a day.

  Making timestamps and dates timezone aware (see **Improvements** above) is the real fix: the
  guard could then compare against the payer's own "today" rather than approximating it with a
  UTC day, and the approximation could be dropped.
- Amounts are held as plain numbers and rendered as USD. Money in floating point is fine at this
  scale but wrong in principle; minor units stored as integers would be the production choice.
- Credentials must be text. A non-string email or password is rejected outright rather than
  coerced, so `{"password": 12345678}` is refused instead of being stringified into something that
  satisfies the length rule and gets hashed and stored.
- A payment must be at least `0.01` — a fraction of a penny is not a payment. Enforced by the
  validator and by a `min` on `PaymentSchema`, sharing `MINIMUM_PAYMENT_AMOUNT`.
- Deleting an order destroys its payment history with it, and is allowed whatever the status —
  including a settled order. That suits a tool where an order created in error should leave
  nothing behind. Somewhere that treats a settled order as a financial record would want a soft
  delete, or a refusal once any payment exists; the UI asks for confirmation and says plainly that
  the payment history goes too.
- Validation is deliberately duplicated rather than shared. Each client validator mirrors its
  server counterpart file-for-file (`src/utils/validation/**` ↔ `client/src/utils/validation/**`)
  so the two cannot disagree about a payload, at the cost of having to change both together. A
  shared package would remove the duplication; a single repo of two apps did not seem to warrant
  one.

## Known issues
- **The duplicate-email check is not atomic.** The `getUserByEmail` guard in the controller is
  check-then-act; two concurrent requests can both pass it, and the second `create` then fails on
  the unique index as an unhandled driver error (500) instead of a clean 400/409.

  It is left as it is deliberately: two people signing up with the same address in the same few
  milliseconds is vanishingly rare, and the unique index still guarantees only one account is
  created. The cost is the wrong status code in that moment, not wrong data. Catching the driver's
  duplicate-key error (code `11000`) around `createUser` would translate it into the same 400 the
  sequential path returns.

## Improvements
- Use a global logger or logging system in `utils/logger.ts` instead of `console.*` logs
- Make timestamps and dates timezone aware in order to be able to accurately filter or find cutomer data based on the timezone they are operating from
- Bound the two endpoints that still answer with a whole set: `GET /orders/export`, which returns
  every order in the requested date range, and `GET /payments/:orderId`, which returns an order's
  full history. Neither is a problem at this size — an export is meant to be the whole set, and an
  order has a handful of payments — but both grow without a ceiling. Streaming the export and
  paging the payment history would be the fix.
- Add the remaining stretch goals: refunds, and an audit log of status changes
