import { fieldErrorsOf } from './api';

/**
 * Failures arrive as `errors: { msg, ...fieldErrors }`. The message goes in the
 * banner; the rest are keyed by field name and belong on the inputs. Only the
 * string-valued ones: the orders endpoint nests `lineItems` as an array, which
 * a flat form has nowhere to put.
 */
export const toFieldErrors = <T>(cause: unknown): Partial<T> =>
    Object.fromEntries(
        Object.entries(fieldErrorsOf(cause)).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string'
        )
    ) as Partial<T>;
