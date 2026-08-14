import type { ReactNode } from 'react';
import { screen, waitFor, within } from '@testing-library/react';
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

import OrderDetail from '../../src/components/OrderDetail';
import { OrderStatus, type Order, type Payment } from '../../src/types';
import { api } from '../../src/utils/api';
import { renderWithProviders } from '../helpers/render';

const buildOrder = (overrides: Partial<Order> = {}): Order => ({
    _id: 'order-1',
    customer: 'Acme Ltd',
    dueDate: '2099-01-01T00:00:00.000Z',
    lineItems: [
        { _id: 'line-1', description: 'Widget', quantity: 2, unitPrice: 500 },
        { _id: 'line-2', description: 'Consulting', quantity: 3, unitPrice: 150 }
    ],
    status: OrderStatus.Pending,
    subTotal: 1450,
    total: 1450,
    user: 'user-1',
    ...overrides
});

const buildPayment = (overrides: Partial<Payment> = {}): Payment => ({
    _id: 'payment-1',
    amount: 400,
    date: '2026-08-01T00:00:00.000Z',
    status: 'paid',
    orderId: 'order-1',
    ...overrides
});

/** Routes by URL: the page reads the order and its payments separately. */
const stubDetail = (order: Order | null, payments: Payment[] = []) =>
    vi.spyOn(api, 'request').mockImplementation(({ url = '' }) => {
        if (url.startsWith('/payments/')) {
            return Promise.resolve({
                data: { success: true, data: payments, count: payments.length },
                status: 200
            } as AxiosResponse);
        }

        return Promise.resolve({ data: { success: true, data: order }, status: 200 } as AxiosResponse);
    });

const stubFailure = (status: number, body: unknown) =>
    vi.spyOn(api, 'request').mockRejectedValue(
        new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
            data: body,
            status
        } as AxiosResponse)
    );

const rowFor = async (label: string) => {
    const cell = await screen.findByRole('cell', { name: label });

    return within(cell.closest('tr') as HTMLElement).getAllByRole('cell');
};

describe('OrderDetail', () => {
    beforeEach(() => {
        navigate.mockClear();
        params.current = { orderId: 'order-1' };
    });

    it('asks for the order named in the route and its payments', async () => {
        const get = stubDetail(buildOrder());
        renderWithProviders(<OrderDetail />);

        await waitFor(() => {
            expect(get).toHaveBeenCalledWith({ method: 'get', url: '/orders/order-1' });
            expect(get).toHaveBeenCalledWith({ method: 'get', url: '/payments/order-1' });
        });
    });

    describe('the order itself', () => {
        it('leads with the customer, status and due date', async () => {
            stubDetail(buildOrder());
            renderWithProviders(<OrderDetail />);

            expect(await screen.findByRole('heading', { name: 'Acme Ltd' })).toBeInTheDocument();
            expect(screen.getByText('Pending')).toBeInTheDocument();
            expect(screen.getByText('Due 1 Jan 2099')).toBeInTheDocument();
        });

        it('marks a lapsed order overdue even though the API still calls it pending', async () => {
            stubDetail(buildOrder({ dueDate: '2020-01-01T00:00:00.000Z' }));
            renderWithProviders(<OrderDetail />);

            expect(await screen.findByText('Overdue')).toBeInTheDocument();
        });
    });

    describe('line items', () => {
        it('lists each one with its own total', async () => {
            stubDetail(buildOrder());
            renderWithProviders(<OrderDetail />);

            const widget = await rowFor('Widget');
            expect(widget[1]).toHaveTextContent('2');
            expect(widget[2]).toHaveTextContent('$500.00');
            expect(widget[3]).toHaveTextContent('$1,000.00');

            const consulting = await rowFor('Consulting');
            expect(consulting[3]).toHaveTextContent('$450.00');
        });

        it('shows the subtotal and total the server computed', async () => {
            stubDetail(buildOrder());
            renderWithProviders(<OrderDetail />);

            expect(await screen.findByText('Subtotal $1,450.00')).toBeInTheDocument();
            expect(screen.getByText('Total $1,450.00')).toBeInTheDocument();
        });
    });

    describe('payment history', () => {
        it('lists every payment with date, note and amount', async () => {
            stubDetail(buildOrder({ status: OrderStatus.PartiallyPaid }), [
                buildPayment({ _id: 'p1', amount: 400, note: 'Bank transfer' }),
                buildPayment({ _id: 'p2', amount: 250, date: '2026-08-05T00:00:00.000Z' })
            ]);
            renderWithProviders(<OrderDetail />);

            const history = within(await screen.findByRole('table', { name: 'Payment history' }));
            expect(history.getByText('Bank transfer')).toBeInTheDocument();
            expect(history.getByText('1 Aug 2026')).toBeInTheDocument();
            expect(history.getByText('5 Aug 2026')).toBeInTheDocument();
            expect(history.getByText('$400.00')).toBeInTheDocument();
            expect(history.getByText('$250.00')).toBeInTheDocument();
        });

        it('adds the payments up', async () => {
            stubDetail(buildOrder({ status: OrderStatus.PartiallyPaid }), [
                buildPayment({ _id: 'p1', amount: 400 }),
                buildPayment({ _id: 'p2', amount: 250 })
            ]);
            renderWithProviders(<OrderDetail />);

            expect(await screen.findByText('Total paid $650.00')).toBeInTheDocument();
        });

        it('says so when nothing has been paid', async () => {
            stubDetail(buildOrder(), []);
            renderWithProviders(<OrderDetail />);

            expect(await screen.findByText(/nothing has been paid against this order yet/i)).toBeInTheDocument();
            expect(screen.queryByRole('table', { name: 'Payment history' })).not.toBeInTheDocument();
        });

        it('shows a dash where a payment carries no note', async () => {
            stubDetail(buildOrder({ status: OrderStatus.PartiallyPaid }), [buildPayment({ note: undefined })]);
            renderWithProviders(<OrderDetail />);

            const history = within(await screen.findByRole('table', { name: 'Payment history' }));
            expect(history.getByText('—')).toBeInTheDocument();
        });
    });

    describe('the amounts', () => {
        it('derives paid and due from the history, not the status', async () => {
            stubDetail(buildOrder({ status: OrderStatus.PartiallyPaid }), [buildPayment({ amount: 400 })]);
            renderWithProviders(<OrderDetail />);

            expect(await screen.findByText('$400.00', { selector: 'h2' })).toBeInTheDocument();
            expect(screen.getByText('$1,050.00', { selector: 'h2' })).toBeInTheDocument();
        });
    });

    describe('recording a payment', () => {
        it('opens the dialog for this order', async () => {
            const user = userEvent.setup();
            stubDetail(buildOrder());
            renderWithProviders(<OrderDetail />);

            await user.click(await screen.findByRole('button', { name: 'Record payment' }));

            const dialog = within(screen.getByRole('dialog'));
            expect(dialog.getByText('Acme Ltd')).toBeInTheDocument();
        });

        it('withholds the action on a settled order', async () => {
            stubDetail(buildOrder({ status: OrderStatus.Paid }), [buildPayment({ amount: 1450 })]);
            renderWithProviders(<OrderDetail />);

            expect(await screen.findByRole('button', { name: 'Record payment' })).toBeDisabled();
        });
    });

    describe('deleting', () => {
        it('asks before deleting anything', async () => {
            const remove = vi.spyOn(api, 'delete');
            const user = userEvent.setup();
            stubDetail(buildOrder());
            renderWithProviders(<OrderDetail />);

            await user.click(await screen.findByRole('button', { name: 'Delete' }));

            expect(within(screen.getByRole('dialog')).getByText(/cannot be undone/i)).toBeInTheDocument();
            expect(remove).not.toHaveBeenCalled();
        });

        it('offers it even on a settled order, unlike editing', async () => {
            stubDetail(buildOrder({ status: OrderStatus.Paid }), [buildPayment({ amount: 1450 })]);
            renderWithProviders(<OrderDetail />);

            expect(await screen.findByRole('button', { name: 'Delete' })).toBeEnabled();
            expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
        });
    });

    describe('when the order cannot be loaded', () => {
        it('reports a missing order with a way back', async () => {
            stubFailure(404, { success: false, errors: { msg: 'Order does not exist' } });
            renderWithProviders(<OrderDetail />);

            expect(await screen.findByText('Order does not exist')).toBeInTheDocument();
            expect(screen.getByRole('link', { name: 'Back to orders' })).toHaveAttribute('href', '/dashboard');
        });

        it('sends an unauthenticated visitor to the login page', async () => {
            stubFailure(401, { success: false, errors: { msg: 'Authentication required' } });
            renderWithProviders(<OrderDetail />);

            await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login' }));
            expect(screen.queryByText('Authentication required')).not.toBeInTheDocument();
        });

        it('offers a retry that succeeds', async () => {
            const get = stubFailure(500, { success: false, errors: { msg: 'Internal server error' } });
            renderWithProviders(<OrderDetail />);

            expect(await screen.findByText('Internal server error')).toBeInTheDocument();

            get.mockImplementation(({ url = '' }) =>
                Promise.resolve({
                    data: url.startsWith('/payments/')
                        ? { success: true, data: [] }
                        : { success: true, data: buildOrder() },
                    status: 200
                } as AxiosResponse)
            );
            await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));

            expect(await screen.findByRole('heading', { name: 'Acme Ltd' })).toBeInTheDocument();
        });
    });
});
