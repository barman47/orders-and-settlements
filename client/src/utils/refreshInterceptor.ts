import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { queryClient } from '../queryClient';

const AUTH_PATHS = ['/api/v1/auth/refresh', '/api/v1/auth/login', '/api/v1/auth/register', '/api/v1/auth/logout'];

type RetriableRequest = InternalAxiosRequestConfig & { retriedAfterRefresh?: boolean };

/**
 * One refresh at a time. A page typically fires several requests at once, and
 * without this every one of them would race to rotate the refresh token — all
 * but the first presenting a token already spent, which the API reads as reuse
 * and responds to by ending every session the user has.
 */
let refreshing: Promise<void> | null = null;

const refreshSession = (): Promise<void> => {
    refreshing ??= axios
        .post('/api/v1/auth/refresh', undefined, { withCredentials: true })
        .then(() => undefined)
        .finally(() => {
            refreshing = null;
        });

    return refreshing;
};

export const installRefreshInterceptor = (): number =>
    axios.interceptors.response.use(
        (response) => response,
        async (error: AxiosError) => {
            const request = error.config as RetriableRequest | undefined;

            const shouldRetry =
                error.response?.status === 401 &&
                request !== undefined &&
                !request.retriedAfterRefresh &&
                !AUTH_PATHS.some((path) => request.url?.startsWith(path));

            if (!shouldRetry) {
                return Promise.reject(error);
            }

            try {
                await refreshSession();
            } catch {
                queryClient.clear();

                return Promise.reject(error);
            }

            request.retriedAfterRefresh = true;

            return axios.request(request);
        }
    );
