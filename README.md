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


### Improvements
- Use a global logger or logging system in `utils/logger.ts` instead of `console.*` logs
- Implement short-lived access tokens with refresh-tokens
- Make timestamps and dates timezone aware in order to be able to accurately filter or find cutomer data based on the timezone they are operating from
- Paginate the order endpoints

### Known issues
- **The duplicate-email check is not atomic.** The `getUserByEmail` guard in the controller is
  check-then-act; two concurrent requests can both pass it, and the second `create` then fails on
  the unique index as an unhandled driver error (500) instead of a clean 400/409.
- **A numeric password is accepted.** `.toString()` coercion means `{"password": 12345678}`
  satisfies the 8-character rule and is hashed and stored. Harmless today, but the endpoint should
  probably reject non-string credentials outright.

### Assumptions
- lineItems is a sub-schema because line items will most likely always be tied to their orders.
- Order due date cannot be set to a date that is in the past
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
