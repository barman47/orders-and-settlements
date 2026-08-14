import { AxiosError, type AxiosResponse } from 'axios';
import { vi } from 'vitest';

import { api } from '../../src/utils/api';

/**
 * Stands in for one API round trip. A non-2xx rejects, as axios does — the whole
 * client reads failures off the rejected AxiosError.
 */
export const stubPost = (status: number, body: unknown) => {
    const request = vi.spyOn(api, 'request');
    const response = { data: body, status } as AxiosResponse;

    if (status >= 200 && status < 300) {
        request.mockResolvedValue(response);
    } else {
        request.mockRejectedValue(new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, response));
    }

    return request;
};

/** A transport-level failure — the request never lands, so there is no response. */
export const stubPostNetworkError = () => {
    const request = vi.spyOn(api, 'request');

    request.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'));

    return request;
};
