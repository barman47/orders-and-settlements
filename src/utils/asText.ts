/**
 * A credential that is not a string is not a credential.
 *
 * `.toString()` coercion let `{"password": 12345678}` satisfy the length rule
 * and be hashed and stored, so anything that is not already text is reduced to
 * an empty string and reported as missing rather than quietly accepted.
 */
export default (value: unknown): string => (typeof value === 'string' ? value : '');

/** True only when something was supplied and it was the wrong type. */
export const isNotText = (value: unknown): boolean =>
    value !== undefined && value !== null && typeof value !== 'string';
