interface PaginationData {
    page?: number;
    limit: number;
    firstCreatedAt?: Date | null;
    lastCreatedAt?: Date | null;
    firstId?: string | null;
    lastId?: string | null;
}

export interface Pagination {
    next?: PaginationData;
    previous?: PaginationData;
    total: number;
    totalPages?: number;
    currentPage?: number;
}

export interface ApiResponse {
    statusCode: number;
    success: boolean;
    data?: unknown;
    msg?: string;
    count?: number;
    errors?: unknown;
    errorCode?: string;
    pagination?: Pagination
}

export interface ErrorObject<T> {
    errors: T;
    isValid: boolean;
};

