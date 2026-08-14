import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { queryClient } from '../../src/queryClient';
import { installRefreshInterceptor } from '../../src/utils/refreshInterceptor';

let interceptorId: number;

// eject() nulls the slot rather than removing it, so a fixed index goes stale
// as soon as the first test tears down.
const rejectedHandler = () => axios.interceptors.response.handlers![interceptorId].rejected!;

/** Builds the 401 the interceptor reacts to, for a given request. */
const unauthorised = (url: string, config: Partial<InternalAxiosRequestConfig> = {}) =>
    new AxiosError('Request failed', 'ERR_BAD_REQUEST', { url, headers: {}, ...config } as InternalAxiosRequestConfig, undefined, {
        status: 401,
        data: { success: false, errors: { msg: 'Authentication required' } }
    } as AxiosResponse);

const ok = (data: unknown = { success: true }) => ({ data, status: 200 }) as AxiosResponse;

describe('the refresh interceptor', () => {
    beforeEach(() => {
        interceptorId = installRefreshInterceptor();
    });

    afterEach(() => {
        axios.interceptors.response.eject(interceptorId);
    });

    it('refreshes and replays the request that got a 401', async () => {
        const post = vi.spyOn(axios, 'post').mockResolvedValue(ok());
        // The replay goes through axios.request, which is what the spy sees.
        const replay = vi.spyOn(axios, 'request').mockResolvedValue(ok({ replayed: true }));

        const result = await rejectedHandler()(unauthorised('/api/v1/orders'));

        expect(post).toHaveBeenCalledWith('/api/v1/auth/refresh', undefined, { withCredentials: true });
        expect(replay).toHaveBeenCalled();
        expect(result.data).toEqual({ replayed: true });
    });

    it('marks the replay so a second 401 is not retried forever', async () => {
        vi.spyOn(axios, 'post').mockResolvedValue(ok());
        const replay = vi.spyOn(axios, 'request').mockResolvedValue(ok());

        await rejectedHandler()(unauthorised('/api/v1/orders'));

        expect(replay.mock.calls[0][0]).toMatchObject({ retriedAfterRefresh: true });
    });

    it('gives up on a request that has already been replayed', async () => {
        const post = vi.spyOn(axios, 'post');
        const alreadyRetried = unauthorised('/api/v1/orders', {
            retriedAfterRefresh: true
        } as Partial<InternalAxiosRequestConfig>);

        await expect(rejectedHandler()(alreadyRetried)).rejects.toBeDefined();
        expect(post).not.toHaveBeenCalled();
    });

    it.each(['/api/v1/auth/login', '/api/v1/auth/register', '/api/v1/auth/refresh', '/api/v1/auth/logout'])(
        'never tries to refresh a 401 from %s',
        async (url) => {
            const post = vi.spyOn(axios, 'post');

            await expect(rejectedHandler()(unauthorised(url))).rejects.toBeDefined();
            // Refreshing after a failed sign-in would be nonsense; refreshing
            // after a failed refresh would be a loop.
            expect(post).not.toHaveBeenCalled();
        }
    );

    it('leaves anything that is not a 401 alone', async () => {
        const post = vi.spyOn(axios, 'post');
        const notFound = new AxiosError('Request failed', 'ERR_BAD_REQUEST', {
            url: '/api/v1/orders',
            headers: {}
        } as InternalAxiosRequestConfig, undefined, { status: 404, data: {} } as AxiosResponse);

        await expect(rejectedHandler()(notFound)).rejects.toBeDefined();
        expect(post).not.toHaveBeenCalled();
    });

    describe('when several requests get a 401 at once', () => {
        it('refreshes only once', async () => {
            let resolveRefresh: (value: AxiosResponse) => void = () => {};
            const post = vi.spyOn(axios, 'post').mockReturnValue(
                new Promise<AxiosResponse>((resolve) => {
                    resolveRefresh = resolve;
                })
            );
            vi.spyOn(axios, 'request').mockResolvedValue(ok());

            const inFlight = [
                rejectedHandler()(unauthorised('/api/v1/orders')),
                rejectedHandler()(unauthorised('/api/v1/payments/1')),
                rejectedHandler()(unauthorised('/api/v1/auth/me'))
            ];

            resolveRefresh(ok());
            await Promise.all(inFlight);

            // Three concurrent refreshes would present a rotated token twice,
            // which the API reads as reuse and answers by ending every session.
            expect(post).toHaveBeenCalledTimes(1);
        });
    });

    describe('when the refresh itself fails', () => {
        it('rejects with the original error and empties the cache', async () => {
            vi.spyOn(axios, 'post').mockRejectedValue(new AxiosError('Refresh failed'));
            const clear = vi.spyOn(queryClient, 'clear');

            await expect(
                rejectedHandler()(unauthorised('/api/v1/orders'))
            ).rejects.toBeDefined();

            expect(clear).toHaveBeenCalled();
        });
    });
});
