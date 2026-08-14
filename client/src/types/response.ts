/**
 * The envelope every API route responds with. `statusCode` is deliberately
 * absent — `sendServerResponse` on the API strips it out of the body and only
 * uses it for the HTTP status.
 */
interface PaginationData {
    page?: number;
    limit: number;
}

export interface Pagination {
    next?: PaginationData;
    previous?: PaginationData;
    total: number;
    totalPages?: number;
    currentPage?: number;
}

export interface ApiResponse<T = unknown> {
    success: boolean;
    data?: T;
    msg?: string;
    count?: number;
    errors?: unknown;
    errorCode?: string;
    pagination?: Pagination;
}

/** Failure bodies carry `errors: { msg, ...fieldErrors }`. */
export type ApiErrorBody = { msg?: string } & Record<string, unknown>;

export interface ErrorObject<T> {
    errors: T;
    isValid: boolean;
}
