import axios, { type AxiosRequestConfig } from 'axios';

import type { ApiErrorBody, ApiResponse } from '../types';

/** The one place the API prefix is written down. */
export const API_BASE_URL = '/api/v1';

/**
 * Every call goes through this instance, so the things that are true of all of
 * them — where the API lives, and that requests must carry the session cookie —
 * are stated once rather than at each call site.
 */
export const api = axios.create({
    // The access token is an httpOnly cookie, and in production the API sits on
    // a different origin than the app.
    withCredentials: true,
    baseURL: API_BASE_URL
});

const messageOf = (error: unknown, fallback: string): string => {
    if (!axios.isAxiosError(error) || !error.response) {
        // No response at all: the request never landed.
        return 'Unable to reach the server. Check your connection and try again.';
    }

    const { msg } = ((error.response.data as ApiResponse<unknown> | undefined)?.errors ?? {}) as ApiErrorBody;

    return msg ?? fallback;
};

/**
 * One shape of failure for the whole client: the API's own message on the
 * Error, and the AxiosError on `cause` so callers can still read the status
 * (see isUnauthenticated) and the per-field errors (see toFieldErrors).
 */
export const toApiError = (error: unknown, fallback: string): Error =>
    new Error(messageOf(error, fallback), { cause: error });

/** The `errors` object of a failure response, message aside. */
export const fieldErrorsOf = (cause: unknown): Record<string, unknown> => {
    if (!axios.isAxiosError(cause)) {
        return {};
    }

    const body = cause.response?.data as ApiResponse<unknown> | undefined;
    const errors = (body?.errors ?? {}) as ApiErrorBody;

    // `msg` is the banner's; everything else is keyed by field name.
    return Object.fromEntries(Object.entries(errors).filter(([key]) => key !== 'msg'));
};

/**
 * For the common case: make the call, hand back `data`, and turn any failure
 * into the error above. Callers wanting the whole envelope use `api` directly.
 */
export const apiRequest = async <T>(config: AxiosRequestConfig, fallback: string): Promise<T | undefined> => {
    try {
        const { data } = await api.request<ApiResponse<T>>(config);

        return data.data;
    } catch (error) {
        throw toApiError(error, fallback);
    }
};
