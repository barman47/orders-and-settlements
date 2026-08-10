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
    accessToken?: string;
    refreshToken?: string;
    expiresIn?: string;
    msg?: string;
    count?: number;
    errors?: unknown;
    errorCode?: string;
    pagination?: Pagination
}
