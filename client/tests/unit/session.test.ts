import { beforeEach, describe, expect, it, vi } from 'vitest';

// The real redirect() throws a router-internal signal; a plain object is enough
// to assert what the guard asked for.
vi.mock('@tanstack/react-router', () => ({
    redirect: vi.fn((options: { to: string }) => ({ redirectedTo: options.to }))
}));

import { redirect } from '@tanstack/react-router';

import { queryClient } from '../../src/queryClient';
import { redirectIfSignedIn, requireSession } from '../../src/utils/session';

const withSession = () =>
    vi.spyOn(queryClient, 'ensureQueryData').mockResolvedValue({ _id: 'user-1', email: 'jane@example.com' });

const withoutSession = () =>
    vi.spyOn(queryClient, 'ensureQueryData').mockRejectedValue(new Error('Authentication required'));

describe('requireSession', () => {
    beforeEach(() => {
        vi.mocked(redirect).mockClear();
    });

    it('lets a signed-in visitor through', async () => {
        withSession();

        await expect(requireSession()).resolves.toBeUndefined();
        expect(redirect).not.toHaveBeenCalled();
    });

    it('sends a signed-out visitor to the login page', async () => {
        withoutSession();

        await expect(requireSession()).rejects.toEqual({ redirectedTo: '/login' });
        expect(redirect).toHaveBeenCalledWith({ to: '/login' });
    });

    it('goes through the query cache, and does not retry a rejection', async () => {
        const ensure = withSession();

        await requireSession();

        // ensureQueryData rather than a bare fetch is what lets a second guarded
        // navigation reuse the answer; retry:false stops a 401 being asked three
        // times before the visitor is sent to log in.
        expect(ensure).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['session'], retry: false }));
    });
});

describe('redirectIfSignedIn', () => {
    beforeEach(() => {
        vi.mocked(redirect).mockClear();
    });

    it('leaves a signed-out visitor on the page they asked for', async () => {
        withoutSession();

        await expect(redirectIfSignedIn()).resolves.toBeUndefined();
        expect(redirect).not.toHaveBeenCalled();
    });

    it('sends a signed-in visitor to the dashboard', async () => {
        withSession();

        await expect(redirectIfSignedIn()).rejects.toEqual({ redirectedTo: '/dashboard' });
        expect(redirect).toHaveBeenCalledWith({ to: '/dashboard' });
    });
});
