import { vi } from 'vitest';

/** Stands in for one API round trip, in the envelope the API actually sends. */
export const stubFetch = (status: number, body: unknown) => {
    const fetchMock = vi.fn().mockResolvedValue({
        ok: status >= 200 && status < 300,
        status,
        json: async () => body
    });

    vi.stubGlobal('fetch', fetchMock);

    return fetchMock;
};

/** A transport-level failure — `fetch` itself rejects, no response to parse. */
export const stubFetchNetworkError = () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    vi.stubGlobal('fetch', fetchMock);

    return fetchMock;
};
