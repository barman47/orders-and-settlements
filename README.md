### Testing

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

**`tests/unit/validateRegisterUser.test.ts`** — the validation matrix as a pure function: email
format, required fields, the 8-character password boundary, password confirmation, and the fact
that the validator does not mutate its input.

**`tests/integration/auth.register.test.ts`** — `POST /api/v1/auth/register` through the real
Express app via supertest:

- 201 with the created user, and neither `password` nor `confirmPassword` in the response
- the password is persisted as a bcrypt hash, never plaintext
- the email is lowercased and trimmed on the way in
- an `httpOnly` `accessToken` cookie is set, carrying a JWT that verifies and whose claims match
  the created user
- a duplicate email is rejected with 400 and creates no second user, including when it differs
  only by case
- invalid payloads return 400 with every offending field, create no user, and set no cookie
- non-string input (`{"email": 123}`) is coerced and rejected as a 400, not a 500

`AppServer.build()` exists so tests can get the fully-wired app without opening a socket or
connecting to a database; `start()` is `build()` plus `connectDB()` and `listen()`.

### Improvements
- Use a global logger or logging system
- Implement short-lived access tokens with refresh-tokens
- Make timestamps and dates timezone aware in order to be able to accurately filter or find cutomer data based on the timezone they are operating from

### Known issues
- **The duplicate-email check is not atomic.** The `getUserByEmail` guard in the controller is
  check-then-act; two concurrent requests can both pass it, and the second `create` then fails on
  the unique index as an unhandled driver error (500) instead of a clean 400/409.
- **A numeric password is accepted.** `.toString()` coercion means `{"password": 12345678}`
  satisfies the 8-character rule and is hashed and stored. Harmless today, but the endpoint should
  probably reject non-string credentials outright.

### Assumptions
- lineItems is a sub-schema because line items will most likely always be tied to their orders.
