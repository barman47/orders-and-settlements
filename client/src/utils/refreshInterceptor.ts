import { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { api } from './api';

import { queryClient } from '../queryClient';

// Relative to the instance's baseURL, which is what `config.url` holds.
const AUTH_PATHS = ['/auth/refresh', '/auth/login', '/auth/register', '/auth/logout'];

type RetriableRequest = InternalAxiosRequestConfig & { retriedAfterRefresh?: boolean };

/**
 * One refresh at a time. A page typically fires several requests at once, and
 * without this every one of them would race to rotate the refresh token — all
 * but the first presenting a token already spent, which the API reads as reuse
 * and responds to by ending every session the user has.
 */
let refreshing: Promise<void> | null = null;

const refreshSession = (): Promise<void> => {
    refreshing ??= api
        .post('/auth/refresh')
        .then(() => undefined)
        .finally(() => {
            refreshing = null;
        });

    return refreshing;
};

export const installRefreshInterceptor = (): number =>
    api.interceptors.response.use(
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

            return api.request(request);
        }
    );
