/**
 * Failures arrive as `errors: { msg, ...fieldErrors }`. The message goes in the
 * banner; the rest are keyed by field name and belong on the inputs. They ride
 * across on the thrown `Error`'s `cause`, so the shape is unknown until checked.
 */
export const toFieldErrors = <T>(cause: unknown): Partial<T> =>
    Object.fromEntries(
        Object.entries((cause ?? {}) as Record<string, unknown>).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string'
        )
    ) as Partial<T>;
