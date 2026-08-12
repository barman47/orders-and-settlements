import axios, { AxiosError, type AxiosResponse } from 'axios';
import { vi } from 'vitest';

/**
 * Stands in for one API round trip, in the envelope the API actually sends.
 * Resolves whatever the status, because the callers pass `validateStatus: () => true`.
 */
export const stubPost = (status: number, body: unknown) => {
    const post = vi.spyOn(axios, 'post');

    post.mockResolvedValue({ data: body, status } as AxiosResponse);

    return post;
};

/** A transport-level failure — the request never lands, so there is no response. */
export const stubPostNetworkError = () => {
    const post = vi.spyOn(axios, 'post');

    post.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'));

    return post;
};
