import type { ReactNode } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({
    useNavigate: () => navigate,
    Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>
}));

import Login from '../../src/components/Login';
import { renderWithProviders } from '../helpers/render';
import { stubFetch, stubFetchNetworkError } from '../helpers/stubFetch';

const VALID = { email: 'returning.user@example.com', password: 'password123' };

const fillForm = async (overrides: Partial<{ email: string; password: string }> = {}) => {
    const user = userEvent.setup();
    const values = { ...VALID, ...overrides };

    if (values.email) await user.type(screen.getByPlaceholderText('Email address'), values.email);
    if (values.password) await user.type(screen.getByPlaceholderText('Password'), values.password);

    return user;
};

const submit = async (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Sign in' }));

describe('Login', () => {
    beforeEach(() => {
        navigate.mockClear();
        renderWithProviders(<Login />);
    });

    describe('client-side validation', () => {
        it('reports every required field and sends nothing when the form is empty', async () => {
            const fetchMock = stubFetch(200, { success: true });
            const user = userEvent.setup();

            await submit(user);

            expect(await screen.findByText('Email Address is required')).toBeInTheDocument();
            expect(screen.getByText('Password is required')).toBeInTheDocument();
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it('rejects a malformed email address', async () => {
            const fetchMock = stubFetch(200, { success: true });
            const user = await fillForm({ email: 'not-an-email' });

            await submit(user);

            expect(await screen.findByText('Invalid Email Address')).toBeInTheDocument();
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it('lets a short password through — login checks presence, not length', async () => {
            const fetchMock = stubFetch(401, { success: false, errors: { msg: 'Invalid email address or password' } });
            const user = await fillForm({ password: 'short' });

            await submit(user);

            await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
            expect(screen.queryByText('Password must be at least 8 characters long')).not.toBeInTheDocument();
        });
    });

    describe('submission', () => {
        it('posts the credentials and redirects to the dashboard', async () => {
            const fetchMock = stubFetch(200, {
                success: true,
                data: { _id: '1', email: VALID.email },
                msg: 'Logged in successfully'
            });
            const user = await fillForm();

            await submit(user);

            await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }));
            expect(fetchMock).toHaveBeenCalledWith(
                '/api/v1/auth/login',
                expect.objectContaining({
                    method: 'POST',
                    // Without this the httpOnly access-token cookie is dropped.
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: VALID.email, password: VALID.password })
                })
            );
        });

        it('shows the rejection without blaming a specific field', async () => {
            stubFetch(401, { success: false, errors: { msg: 'Invalid email address or password' } });
            const user = await fillForm();

            await submit(user);

            expect(await screen.findByText('Invalid email address or password')).toBeInTheDocument();
            // The API deliberately does not say which of the two was wrong.
            expect(screen.getByPlaceholderText('Email address')).toHaveAttribute('aria-invalid', 'false');
            expect(screen.getByPlaceholderText('Password')).toHaveAttribute('aria-invalid', 'false');
            expect(navigate).not.toHaveBeenCalled();
        });

        it('pins server-side field errors to their inputs', async () => {
            stubFetch(400, {
                success: false,
                errors: { msg: 'Invalid sign in data', email: 'Email Address is required' }
            });
            const user = await fillForm();

            await submit(user);

            expect(await screen.findByText('Invalid sign in data')).toBeInTheDocument();
            expect(screen.getByText('Email Address is required')).toBeInTheDocument();
            expect(navigate).not.toHaveBeenCalled();
        });

        it('reports a reachability problem when the request never lands', async () => {
            stubFetchNetworkError();
            const user = await fillForm();

            await submit(user);

            expect(
                await screen.findByText('Unable to reach the server. Check your connection and try again.')
            ).toBeInTheDocument();
            expect(navigate).not.toHaveBeenCalled();
        });

        it('clears the previous failure once the user edits a field', async () => {
            stubFetch(401, { success: false, errors: { msg: 'Invalid email address or password' } });
            const user = await fillForm();

            await submit(user);
            expect(await screen.findByText('Invalid email address or password')).toBeInTheDocument();

            await user.type(screen.getByPlaceholderText('Password'), '4');

            await waitFor(() =>
                expect(screen.queryByText('Invalid email address or password')).not.toBeInTheDocument()
            );
        });
    });
});
