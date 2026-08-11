# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev         # nodemon + ts-node with tsconfig-paths, entry src/app.ts
npm run build       # tsc, then tsc-alias to rewrite @app/* aliases in build/
npm start           # node ./build/src/app.js
npm test            # jest --runInBand (required: the suite shares one in-memory MongoDB)
npm run test:watch
npm run typecheck   # typechecks src (tsconfig.json) AND tests (tests/tsconfig.json)
```

Single test file / single case:

```bash
npx jest tests/integration/auth.login.test.ts
npx jest -t 'responds 201'
```

There is no linter configured. `npm run typecheck` is the only static gate — run it after changes,
since `noUnusedLocals`/`noUnusedParameters` are on and `noEmitOnError` will block the build.

First `npm test` downloads a ~100 MB MongoDB binary for `mongodb-memory-server`.

## Architecture

Express 5 + Mongoose REST API. All routes are mounted under `/api/v1` (`src/routes.ts`).

**Request flow:** `src/routes/*.ts` → `src/controllers/*.ts` → `src/services/api/*.service.ts` →
`src/models/*.ts`. Controllers only validate input, translate failures into errors, and shape the
response; all Mongoose access lives in the service layer.

Bootstrap is `src/app.ts` → `AppServer` (`src/server.ts`). `AppServer.build()` assembles middleware
and routes and returns the app without connecting to Mongo or listening — `start()` does those.
Tests use `build()` directly (`tests/helpers/testApp.ts`).

### Conventions that are easy to get wrong

- **Routes/controllers/services are classes exported as singletons or called via `prototype`.**
  Handlers are registered as `Order.prototype.create`, so they run unbound — a handler must never
  reference `this`. Services export a ready instance (`orderService`, `authService`).

- **Every async handler is wrapped in `asyncHandler`** (`src/middleware/errorHandler.ts`). Handlers
  do not try/catch; they `throw` and the global error handler responds.

- **Errors are thrown as `AppError` subclasses** (`src/utils/AppError.ts`: `BadRequestError`,
  `ValidationError`, `UnauthorizedError`, `NotFoundError`, `ConflictError`, …). Status code, message
  and field errors travel on the error; nothing passes status codes down through layers.
  `globalErrorHandler` → `sendErrorResponse` → `sendServerResponse`. Only non-operational / 5xx
  errors are logged for reporting.

- **All success responses go through `sendServerResponse`** with the `ApiResponse` shape from
  `src/types/response.ts` (`success`, `statusCode`, `data`, `msg`, optional `errors`, `errorCode`,
  `pagination`). Errors come back as `{ success: false, errors: { msg, ...fieldErrors } }`.

- **Validation is hand-rolled**, not schema-library based. Each `src/utils/validation/<domain>/<action>.ts`
  exports `validateX(data): { errors, isValid }`, built on `validator` plus `src/utils/isEmpty.ts`.
  The controller calls it first and throws `ValidationError` with the `errors` object. Mongoose schema
  rules are the second, independent line of defence — keep the two in step (e.g.
  `MINIMUM_PASSWORD_LENGTH` in `src/utils/constants.ts` is shared by both).

- **Path alias `@app/*` → `src/*`** must be honoured in three places when it changes: `tsconfig.json`
  `paths`, `jest.config.ts` `moduleNameMapper`, and the `tsc-alias` build step. Tests under `tests/`
  import src via relative paths in helpers but `@app/*` in test bodies; both work.

### Auth

JWT is issued by the `getSignedJwtToken` method on the User schema and set as an httpOnly cookie
named by `ACCESS_TOKEN_COOKIE` (`accessToken`) via `src/utils/tokenCookie.ts` — never returned in the
body. `AuthMiddleware.prototype.protect` (`src/services/auth-middleware.ts`) reads that cookie,
verifies it, and assigns `req.user: AuthPayload`. That `Request.user` augmentation lives in
`src/@types/express/index.d.ts`, which is why `tsconfig.json` sets `ts-node.files: true` and
`tests/tsconfig.json` explicitly includes `../src/@types/**/*.d.ts` — drop either and `req.user`
stops typechecking.

Password hashing is a `pre('save')` hook on `UserSchema`; `password` is `select: false`, so reads
that need it pass `selectPassword` to `authService.getUserByEmail`.

### Orders

`subTotal` and `total` are **never accepted from the client**. `OrderSchema.pre('validate')` recomputes
them from `lineItems` using `orderService.getTotals`. `lineItems` is an embedded sub-schema, not a
separate collection. Status is a string union (`OrderStatus` in `src/types/order.ts`) rather than a
TS enum, with `ORDER_STATUS_VALUES` feeding the Mongoose enum validator.

### Current state

Only `POST /api/v1/orders` is implemented and protected; `GET/PATCH/DELETE /orders(/:id)` are empty
stubs in `src/controllers/Order.ts` and are registered **without** `AuthMiddleware.protect` — add it
when implementing them. `Payment` has a model and types but no routes, controller or service yet.

## Configuration

`src/config.ts` snapshots `process.env` into a `config` singleton **at import time**, so anything that
sets env vars must run before it is imported (see `tests/setup-env.ts`, wired as jest `setupFiles`).
Env vars: `PORT`, `CLIENT_URL`, `ALLOWED_ORIGINS`, `NODE_ENV`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRE`
(milliseconds — it is passed straight to the cookie `maxAge`), `REFRESH_TOKEN_SECRET`,
`REFRESH_TOKEN_EXPIRE`.

## Testing

Jest + ts-jest, `roots: tests/`. `tests/setup-db.ts` spins up `mongodb-memory-server` once, syncs
indexes, and wipes every collection after each test — so tests exercise the real schema, hooks and
unique indexes rather than mocks. It deliberately avoids `src/db.ts`, whose `connectDB`/`disconnectDB`
call `process.exit(1)` on failure and would kill the runner. `tests/setup-console.ts` silences
console output.

`tests/unit/` covers validators directly; `tests/integration/` drives the app through supertest.
Build payloads with `tests/helpers/factories.ts` (overrides are typed `unknown` so tests can post
malformed input) and seed with `tests/helpers/seed.ts`.

## Known issues (from README)

- The duplicate-email guard in the register controller is check-then-act, so concurrent requests can
  race past it and surface the unique-index violation as a 500 instead of a 400/409.
- `.toString()` coercion in the register validator lets a numeric password (`{"password": 12345678}`)
  through.
