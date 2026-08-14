/**
 * A credential that is not a string is not a credential. Mirrors
 * `src/utils/asText.ts` on the API, where the coercion this replaces let
 * `{"password": 12345678}` be hashed and stored.
 */
export default (value: unknown): string => (typeof value === 'string' ? value : '');

/** True only when something was supplied and it was the wrong type. */
export const isNotText = (value: unknown): boolean =>
    value !== undefined && value !== null && typeof value !== 'string';
