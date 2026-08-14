import type { ReactNode } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { navigate, params } = vi.hoisted(() => ({
    navigate: vi.fn(),
    params: { current: { orderId: 'order-1' } as Record<string, unknown> }
}));

vi.mock('@tanstack/react-router', () => ({
    useNavigate: () => navigate,
    useParams: () => params.current,
    Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>
}));

import EditOrder from '../../src/components/EditOrder';
import { OrderStatus, type Order } from '../../src/types';
import { api } from '../../src/utils/api';
import { renderWithProviders } from '../helpers/render';

const buildOrder = (overrides: Partial<Order> = {}): Order => ({
    _id: 'order-1',
    customer: 'Acme Ltd',
    dueDate: '2099-01-01T00:00:00.000Z',
    lineItems: [{ _id: 'line-1', description: 'Widget', quantity: 2, unitPrice: 500 }],
    status: OrderStatus.Pending,
    subTotal: 1000,
    total: 1000,
    user: 'user-1',
    ...overrides
});

const stubOrder = (order: Order) =>
    vi.spyOn(api, 'request').mockResolvedValue({ data: { success: true, data: order }, status: 200 } as AxiosResponse);

const stubFailure = (status: number, body: unknown) =>
    vi.spyOn(api, 'request').mockRejectedValue(
        new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
            data: body,
            status
        } as AxiosResponse)
    );

describe('EditOrder', () => {
    beforeEach(() => {
        navigate.mockClear();
        params.current = { orderId: 'order-1' };
    });

    it('loads the order named in the route', async () => {
        const get = stubOrder(buildOrder());
        renderWithProviders(<EditOrder />);

        await waitFor(() => expect(get).toHaveBeenCalledWith({ method: 'get', url: '/orders/order-1' }));
    });

    describe('an order that can still be changed', () => {
        it('opens the form already filled in', async () => {
            stubOrder(buildOrder());
            renderWithProviders(<EditOrder />);

            expect(await screen.findByRole('heading', { name: 'Edit order' })).toBeInTheDocument();
            expect(screen.getByLabelText('Customer')).toHaveValue('Acme Ltd');
            // A date input needs yyyy-mm-dd, not the ISO timestamp the API sends.
            expect(screen.getByLabelText('Due date')).toHaveValue('2099-01-01');
            expect(screen.getByLabelText('Description')).toHaveValue('Widget');
            expect(screen.getByLabelText('Qty')).toHaveValue(2);
            expect(screen.getByLabelText('Unit price')).toHaveValue(500);
        });

        it('offers Save changes rather than Create order', async () => {
            stubOrder(buildOrder());
            renderWithProviders(<EditOrder />);

            expect(await screen.findByRole('button', { name: 'Save changes' })).toBeInTheDocument();
            expect(screen.queryByRole('button', { name: 'Create order' })).not.toBeInTheDocument();
        });

        it('shows the totals of the order as loaded', async () => {
            stubOrder(buildOrder());
            renderWithProviders(<EditOrder />);

            expect(await screen.findByText('Total $1,000.00')).toBeInTheDocument();
        });
    });

    describe('an order that has been paid in full', () => {
        it('refuses to open the form and says why', async () => {
            stubOrder(buildOrder({ status: OrderStatus.Paid }));
            renderWithProviders(<EditOrder />);

            expect(await screen.findByText(/paid in full, so it can no longer be edited/i)).toBeInTheDocument();
            expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
            expect(screen.queryByLabelText('Customer')).not.toBeInTheDocument();
        });

        it('offers a way back to the order', async () => {
            const user = userEvent.setup();
            stubOrder(buildOrder({ status: OrderStatus.Paid }));
            renderWithProviders(<EditOrder />);

            await user.click(await screen.findByRole('button', { name: 'Back to the order' }));

            expect(navigate).toHaveBeenCalledWith({ to: '/orders/$orderId', params: { orderId: 'order-1' } });
        });
    });

    describe('when the order cannot be loaded', () => {
        it('reports a missing order', async () => {
            stubFailure(404, { success: false, errors: { msg: 'Order does not exist' } });
            renderWithProviders(<EditOrder />);

            expect(await screen.findByText('Order does not exist')).toBeInTheDocument();
        });

        it('sends an unauthenticated visitor to the login page', async () => {
            stubFailure(401, { success: false, errors: { msg: 'Authentication required' } });
            renderWithProviders(<EditOrder />);

            await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login' }));
        });
    });
});
