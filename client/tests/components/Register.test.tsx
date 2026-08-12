import type { ReactNode } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({
    useNavigate: () => navigate,
    Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>
}));

import Register from '../../src/components/Register';
import { renderWithProviders } from '../helpers/render';
import { stubFetch, stubFetchNetworkError } from '../helpers/stubFetch';

const VALID = { email: 'new.user@example.com', password: 'password123' };

const fillForm = async (overrides: Partial<{ email: string; password: string; confirmPassword: string }> = {}) => {
    const user = userEvent.setup();
    const values = { email: VALID.email, password: VALID.password, confirmPassword: VALID.password, ...overrides };

    if (values.email) await user.type(screen.getByPlaceholderText('Email address'), values.email);
    if (values.password) await user.type(screen.getByPlaceholderText('Password'), values.password);
    if (values.confirmPassword) await user.type(screen.getByPlaceholderText('Confirm password'), values.confirmPassword);

    return user;
};

const submit = async (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Create account' }));

describe('Register', () => {
    beforeEach(() => {
        navigate.mockClear();
        renderWithProviders(<Register />);
    });

    describe('client-side validation', () => {
        it('reports every required field and sends nothing when the form is empty', async () => {
            const fetchMock = stubFetch(201, { success: true });
            const user = userEvent.setup();

            await submit(user);

            expect(await screen.findByText('Email Address is required')).toBeInTheDocument();
            expect(screen.getByText('Password is required')).toBeInTheDocument();
            expect(screen.getByText('Confirm your password')).toBeInTheDocument();
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it('rejects a malformed email address', async () => {
            const fetchMock = stubFetch(201, { success: true });
            const user = await fillForm({ email: 'not-an-email' });

            await submit(user);

            expect(await screen.findByText('Invalid Email Address')).toBeInTheDocument();
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it('rejects a password below the minimum length', async () => {
            const fetchMock = stubFetch(201, { success: true });
            const user = await fillForm({ password: 'short', confirmPassword: 'short' });

            await submit(user);

            expect(await screen.findByText('Password must be at least 8 characters long')).toBeInTheDocument();
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it('rejects a confirmation that does not match the password', async () => {
            const fetchMock = stubFetch(201, { success: true });
            const user = await fillForm({ confirmPassword: 'password124' });

            await submit(user);

            expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
            expect(fetchMock).not.toHaveBeenCalled();
        });
    });

    describe('submission', () => {
        it('posts the credentials and redirects to the dashboard', async () => {
            const fetchMock = stubFetch(201, {
                success: true,
                data: { _id: '1', email: VALID.email },
                msg: 'User registered successfully'
            });
            const user = await fillForm();

            await submit(user);

            await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }));
            expect(fetchMock).toHaveBeenCalledWith(
                '/api/v1/auth/register',
                expect.objectContaining({
                    method: 'POST',
                    // Without this the httpOnly access-token cookie is dropped.
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email: VALID.email,
                        password: VALID.password,
                        confirmPassword: VALID.password
                    })
                })
            );
        });

        it('pins a duplicate-email error to the input and keeps the user on the page', async () => {
            stubFetch(400, {
                success: false,
                errors: { msg: 'User already exists', email: 'Email already exists' }
            });
            const user = await fillForm();

            await submit(user);

            expect(await screen.findByText('User already exists')).toBeInTheDocument();
            expect(screen.getByText('Email already exists')).toBeInTheDocument();
            expect(navigate).not.toHaveBeenCalled();
        });

        it('shows the API message when validation fails server-side', async () => {
            stubFetch(400, {
                success: false,
                errors: { msg: 'Invalid signup data', password: 'Password must be at least 8 characters long' }
            });
            const user = await fillForm();

            await submit(user);

            expect(await screen.findByText('Invalid signup data')).toBeInTheDocument();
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
            stubFetch(400, { success: false, errors: { msg: 'User already exists', email: 'Email already exists' } });
            const user = await fillForm();

            await submit(user);
            expect(await screen.findByText('User already exists')).toBeInTheDocument();

            await user.type(screen.getByPlaceholderText('Email address'), 'x');

            await waitFor(() => expect(screen.queryByText('User already exists')).not.toBeInTheDocument());
            expect(screen.queryByText('Email already exists')).not.toBeInTheDocument();
        });
    });
});
