/**
 * The envelope every API route responds with. `statusCode` is deliberately
 * absent — `sendServerResponse` on the API strips it out of the body and only
 * uses it for the HTTP status.
 */
export interface ApiResponse<T = unknown> {
    success: boolean;
    data?: T;
    msg?: string;
    count?: number;
    errors?: unknown;
    errorCode?: string;
}

/** Failure bodies carry `errors: { msg, ...fieldErrors }`. */
export type ApiErrorBody = { msg?: string } & Record<string, unknown>;

export interface ErrorObject<T> {
    errors: T;
    isValid: boolean;
}
