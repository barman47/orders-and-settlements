import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axios, { AxiosError, type AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({
    useNavigate: () => navigate,
    // session.ts imports redirect at module load; the header never calls it.
    redirect: vi.fn()
}));

import AppHeader from '../../src/components/AppHeader';
import { renderWithProviders } from '../helpers/render';

const stubSession = (email = 'jane@example.com') =>
    vi.spyOn(axios, 'get').mockResolvedValue({
        data: { success: true, data: { _id: 'user-1', email } },
        status: 200
    } as AxiosResponse);

const stubNoSession = () =>
    vi.spyOn(axios, 'get').mockRejectedValue(
        new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
            data: { success: false, errors: { msg: 'Authentication required' } },
            status: 401
        } as AxiosResponse)
    );

describe('AppHeader', () => {
    beforeEach(() => {
        navigate.mockClear();
    });

    it('asks who is signed in', async () => {
        const get = stubSession();
        renderWithProviders(<AppHeader />);

        await waitFor(() => expect(get).toHaveBeenCalledWith('/api/v1/auth/me', { withCredentials: true }));
    });

    it('shows the signed-in email and a way out', async () => {
        stubSession('jane@example.com');
        renderWithProviders(<AppHeader />);

        expect(await screen.findByText('jane@example.com')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    });

    it('renders nothing at all when signed out', async () => {
        const get = stubNoSession();
        const { container } = renderWithProviders(<AppHeader />);

        await waitFor(() => expect(get).toHaveBeenCalled());
        // The sign-in and register pages should not carry a header.
        await waitFor(() => expect(container).toBeEmptyDOMElement());
    });

    describe('signing out', () => {
        it('posts to the logout endpoint with credentials', async () => {
            stubSession();
            const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { success: true }, status: 200 } as AxiosResponse);
            const user = userEvent.setup();
            renderWithProviders(<AppHeader />);

            await user.click(await screen.findByRole('button', { name: 'Sign out' }));

            await waitFor(() =>
                expect(post).toHaveBeenCalledWith('/api/v1/auth/logout', undefined, { withCredentials: true })
            );
        });

        it('returns to the login page', async () => {
            stubSession();
            vi.spyOn(axios, 'post').mockResolvedValue({ data: { success: true }, status: 200 } as AxiosResponse);
            const user = userEvent.setup();
            renderWithProviders(<AppHeader />);

            await user.click(await screen.findByRole('button', { name: 'Sign out' }));

            await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login' }));
        });

        it('drops the header once the session is gone', async () => {
            const get = stubSession();
            vi.spyOn(axios, 'post').mockResolvedValue({ data: { success: true }, status: 200 } as AxiosResponse);
            const user = userEvent.setup();
            renderWithProviders(<AppHeader />);

            await screen.findByText('jane@example.com');

            // queryClient.clear() drops the cached session and refetches it; by
            // then the server has cleared the cookie, so the answer is a 401.
            get.mockRejectedValue(
                new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
                    data: { success: false, errors: { msg: 'Authentication required' } },
                    status: 401
                } as AxiosResponse)
            );
            await user.click(screen.getByRole('button', { name: 'Sign out' }));

            await waitFor(() => expect(screen.queryByText('jane@example.com')).not.toBeInTheDocument());
        });
    });
});
