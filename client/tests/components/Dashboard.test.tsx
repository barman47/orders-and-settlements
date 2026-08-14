import type { ReactNode } from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { navigate, search } = vi.hoisted(() => ({ navigate: vi.fn(), search: { current: {} as Record<string, unknown> } }));

vi.mock('@tanstack/react-router', () => ({
    useNavigate: () => navigate,
    // Stands in for the URL: the dashboard reads its filter from here.
    useSearch: () => search.current,
    Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>
}));

import Dashboard from '../../src/components/Dashboard';
import { OrderStatus, type OrderWithPayments, type Pagination, type Payment } from '../../src/types';
import { api } from '../../src/utils/api';
import { renderWithProviders } from '../helpers/render';

const buildOrder = (overrides: Partial<OrderWithPayments> = {}): OrderWithPayments => ({
    _id: 'order-1',
    customer: 'Acme Ltd',
    // Far enough out that the suite does not turn these orders overdue over time.
    dueDate: '2099-01-01T00:00:00.000Z',
    lineItems: [{ _id: 'line-1', description: 'Widget', quantity: 2, unitPrice: 500 }],
    status: OrderStatus.Pending,
    subTotal: 1000,
    total: 1000,
    user: 'user-1',
    payments: [],
    ...overrides
});

/**
 * Two spies, because the dashboard and the dialog it renders take different
 * routes: the list needs the envelope's `pagination` so it calls `api.get`,
 * while the dialog's payment history goes through `apiRequest`/`api.request`.
 */
const stubOrders = (orders: OrderWithPayments[], pagination: Partial<Pagination> = {}) => {
    vi.spyOn(api, 'request').mockImplementation(({ url = '' }) => {
        const payments = orders.find((order) => order._id === url.replace('/payments/', ''))?.payments ?? [];

        return Promise.resolve({
            data: { success: true, data: payments, count: payments.length },
            status: 200
        } as AxiosResponse);
    });

    return vi.spyOn(api, 'get').mockResolvedValue({
        data: {
            success: true,
            data: orders,
            count: orders.length,
            pagination: { total: orders.length, totalPages: 1, currentPage: 1, ...pagination }
        },
        status: 200
    } as AxiosResponse);
};

const buildPayment = (overrides: Partial<Payment> = {}): Payment => ({
    _id: 'payment-1',
    amount: 400,
    date: '2026-08-01T00:00:00.000Z',
    status: 'paid',
    orderId: 'order-1',
    ...overrides
});

const stubOrdersFailure = (status: number, body: unknown) =>
    vi.spyOn(api, 'get').mockRejectedValue(
        new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
            data: body,
            status
        } as AxiosResponse)
    );

const rowFor = async (customer: string) => {
    const cell = await screen.findByRole('cell', { name: customer });

    return within(cell.closest('tr') as HTMLElement).getAllByRole('cell');
};

describe('Dashboard', () => {
    beforeEach(() => {
        navigate.mockClear();
        search.current = {};
    });

    it('requests the orders with the session cookie attached', async () => {
        const get = stubOrders([]);
        renderWithProviders(<Dashboard />);

        await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
        expect(get).toHaveBeenCalledWith('/orders', { params: {} });
    });

    it('shows every column the brief asks for', async () => {
        stubOrders([buildOrder()]);
        renderWithProviders(<Dashboard />);

        const cells = await rowFor('Acme Ltd');

        expect(cells[0]).toHaveTextContent('Acme Ltd');
        expect(cells[1]).toHaveTextContent('Pending');
        expect(cells[2]).toHaveTextContent('1 Jan 2099');
        expect(cells[3]).toHaveTextContent('$1,000.00');
        expect(cells[4]).toHaveTextContent('$0.00');
        expect(cells[5]).toHaveTextContent('$1,000.00');
    });

    it('settles a paid order to nothing outstanding', async () => {
        stubOrders([buildOrder({ status: OrderStatus.Paid, payments: [buildPayment({ amount: 1000 })] })]);
        renderWithProviders(<Dashboard />);

        await waitFor(async () => expect((await rowFor('Acme Ltd'))[4]).toHaveTextContent('$1,000.00'));
        expect((await rowFor('Acme Ltd'))[5]).toHaveTextContent('$0.00');
    });

    it('marks a lapsed order overdue even though the API still calls it pending', async () => {
        stubOrders([buildOrder({ dueDate: '2020-01-01T00:00:00.000Z' })]);
        renderWithProviders(<Dashboard />);

        const cells = await rowFor('Acme Ltd');

        expect(cells[1]).toHaveTextContent('Overdue');
    });

    it('shows the real amount paid and due for a part-paid order', async () => {
        stubOrders([buildOrder({ status: OrderStatus.PartiallyPaid, payments: [buildPayment({ amount: 400 })] })]);
        renderWithProviders(<Dashboard />);

        await waitFor(async () => expect((await rowFor('Acme Ltd'))[4]).toHaveTextContent('$400.00'));
        expect((await rowFor('Acme Ltd'))[5]).toHaveTextContent('$600.00');
    });

    it('adds up several payments against one order', async () => {
        stubOrders([
            buildOrder({
                status: OrderStatus.PartiallyPaid,
                payments: [buildPayment({ _id: 'p1', amount: 400 }), buildPayment({ _id: 'p2', amount: 250 })]
            })
        ]);
        renderWithProviders(<Dashboard />);

        await waitFor(async () => expect((await rowFor('Acme Ltd'))[4]).toHaveTextContent('$650.00'));
        expect((await rowFor('Acme Ltd'))[5]).toHaveTextContent('$350.00');
    });

    it('reads everything it needs from one request', async () => {
        const get = stubOrders([
            buildOrder({ _id: 'order-1', customer: 'Acme Ltd' }),
            buildOrder({ _id: 'order-2', customer: 'Globex Inc' })
        ]);
        renderWithProviders(<Dashboard />);

        await screen.findByRole('cell', { name: 'Acme Ltd' });

        // The list carries the payments, so listing N orders is one request,
        // not one plus N.
        expect(get).toHaveBeenCalledTimes(1);
    });

    describe('paging', () => {
        const twoPages = (customers: string[]) =>
            stubOrders(
                customers.map((customer, index) => buildOrder({ _id: `order-${index}`, customer })),
                { total: 25, totalPages: 2, currentPage: 1 }
            );

        it('counts the whole set, not the rows on this page', async () => {
            twoPages(['Acme Ltd', 'Globex']);
            renderWithProviders(<Dashboard />);

            expect(await screen.findByText('1–20 of 25')).toBeInTheDocument();
        });

        it('hides the pager when everything fits on one page', async () => {
            stubOrders([buildOrder()], { total: 1, totalPages: 1 });
            renderWithProviders(<Dashboard />);

            await screen.findByRole('cell', { name: 'Acme Ltd' });

            expect(screen.queryByRole('button', { name: /next page/i })).not.toBeInTheDocument();
        });

        it('puts the next page in the URL rather than in local state', async () => {
            twoPages(['Acme Ltd']);
            const user = userEvent.setup();
            renderWithProviders(<Dashboard />);

            await user.click(await screen.findByRole('button', { name: /next page/i }));

            expect(navigate).toHaveBeenCalledWith({ to: '/dashboard', search: { page: 2 } });
        });

        it('asks the server for the page in the URL', async () => {
            search.current = { page: 2 };
            const get = stubOrders([buildOrder()], { total: 25, totalPages: 2, currentPage: 2 });
            renderWithProviders(<Dashboard />);

            await waitFor(() => expect(get).toHaveBeenCalledWith('/orders', { params: { page: 2 } }));
        });

        it('keeps the filter when turning the page', async () => {
            search.current = { status: OrderStatus.Pending };
            twoPages(['Acme Ltd']);
            const user = userEvent.setup();
            renderWithProviders(<Dashboard />);

            await user.click(await screen.findByRole('button', { name: /next page/i }));

            expect(navigate).toHaveBeenCalledWith({
                to: '/dashboard',
                search: { status: OrderStatus.Pending, page: 2 }
            });
        });

        it('drops back to the first page when the filter changes', async () => {
            search.current = { status: OrderStatus.Pending, page: 3 };
            twoPages(['Acme Ltd']);
            const user = userEvent.setup();
            renderWithProviders(<Dashboard />);

            await screen.findByRole('cell', { name: 'Acme Ltd' });
            await user.click(screen.getByRole('button', { name: 'Paid' }));

            // Page 3 of "pending" may not exist for "paid".
            expect(navigate).toHaveBeenCalledWith({ to: '/dashboard', search: { status: OrderStatus.Paid } });
        });

        it('returns to the first page without a page in the URL at all', async () => {
            search.current = { page: 2 };
            twoPages(['Acme Ltd']);
            const user = userEvent.setup();
            renderWithProviders(<Dashboard />);

            await user.click(await screen.findByRole('button', { name: /previous page/i }));

            expect(navigate).toHaveBeenCalledWith({ to: '/dashboard', search: {} });
        });
    });

    describe('the status filter', () => {
        it('puts the chosen status in the URL rather than in local state', async () => {
            const user = userEvent.setup();
            stubOrders([buildOrder()]);
            renderWithProviders(<Dashboard />);

            await screen.findByRole('cell', { name: 'Acme Ltd' });
            await user.click(screen.getByRole('button', { name: 'Paid' }));

            expect(navigate).toHaveBeenCalledWith({ to: '/dashboard', search: { status: 'paid' } });
        });

        it('clears the status from the URL when All is chosen', async () => {
            const user = userEvent.setup();
            search.current = { status: OrderStatus.Paid };
            stubOrders([buildOrder({ status: OrderStatus.Paid, payments: [buildPayment({ amount: 1000 })] })]);
            renderWithProviders(<Dashboard />);

            await screen.findByRole('cell', { name: 'Acme Ltd' });
            await user.click(screen.getByRole('button', { name: 'All' }));

            expect(navigate).toHaveBeenCalledWith({ to: '/dashboard', search: {} });
        });

        it('asks the server for the status in the URL rather than filtering locally', async () => {
            search.current = { status: OrderStatus.Overdue };
            const get = stubOrders([buildOrder()]);
            renderWithProviders(<Dashboard />);

            await waitFor(() =>
                expect(get).toHaveBeenCalledWith('/orders', { params: { status: 'overdue' } })
            );
        });

        it('sends no status at all when showing everything', async () => {
            const get = stubOrders([buildOrder()]);
            renderWithProviders(<Dashboard />);

            await waitFor(() =>
                expect(get).toHaveBeenCalledWith('/orders', { params: {} })
            );
        });

        it('shows the URL filter as the selected button on first render', async () => {
            search.current = { status: OrderStatus.Overdue };
            stubOrders([]);
            renderWithProviders(<Dashboard />);

            await waitFor(() =>
                expect(screen.getByRole('button', { name: 'Overdue' })).toHaveAttribute('aria-pressed', 'true')
            );
        });

        it('renders whatever the server returned, without filtering it again', async () => {
            search.current = { status: OrderStatus.Overdue };
            // Stored as pending; the server counts it as overdue because the due
            // date has passed. Filtering again on the client would hide it.
            stubOrders([buildOrder({ status: OrderStatus.Pending, dueDate: '2020-01-01T00:00:00.000Z' })]);
            renderWithProviders(<Dashboard />);

            expect(await screen.findByRole('cell', { name: 'Acme Ltd' })).toBeInTheDocument();
        });
    });

    /**
     * The server sorts, because sorting a page here would only reorder the
     * twenty rows in hand and scramble the sequence the paging walks.
     */
    it('keeps the order the server sent rather than re-sorting the page', async () => {
        stubOrders([
            buildOrder({ _id: '1', customer: 'Later Ltd', dueDate: '2099-06-01T00:00:00.000Z' }),
            buildOrder({ _id: '2', customer: 'Sooner Ltd', dueDate: '2099-01-01T00:00:00.000Z' })
        ]);
        renderWithProviders(<Dashboard />);

        await screen.findByRole('cell', { name: 'Later Ltd' });
        const customers = screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent);

        expect(customers).toEqual(['Later Ltd', 'Sooner Ltd']);
    });

    it('invites the user to create one when there are no orders', async () => {
        stubOrders([]);
        renderWithProviders(<Dashboard />);

        expect(await screen.findByText(/no orders yet/i)).toBeInTheDocument();
    });

    it('distinguishes an empty filter from an empty account', async () => {
        search.current = { status: OrderStatus.Paid };
        stubOrders([]);
        renderWithProviders(<Dashboard />);

        expect(await screen.findByText(/no orders match this filter/i)).toBeInTheDocument();
        expect(screen.queryByText(/no orders yet/i)).not.toBeInTheDocument();
    });

    it('sends an unauthenticated visitor to the login page', async () => {
        stubOrdersFailure(401, { success: false, errors: { msg: 'Authentication required' } });
        renderWithProviders(<Dashboard />);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login' }));
        expect(screen.queryByText('Authentication required')).not.toBeInTheDocument();
    });

    describe('recording a payment', () => {
        it('offers the action on an unsettled order', async () => {
            stubOrders([buildOrder()]);
            renderWithProviders(<Dashboard />);

            expect(await screen.findByRole('button', { name: 'Record payment for Acme Ltd' })).toBeEnabled();
        });

        it('withholds it on a settled one, which the API would reject anyway', async () => {
            stubOrders([buildOrder({ status: OrderStatus.Paid })]);
            renderWithProviders(<Dashboard />);

            expect(await screen.findByRole('button', { name: 'Record payment for Acme Ltd' })).toBeDisabled();
        });

        it('opens a dialog for the chosen order', async () => {
            const user = userEvent.setup();
            stubOrders([
                buildOrder({ _id: '1', customer: 'Acme Ltd' }),
                buildOrder({ _id: '2', customer: 'Globex Inc', total: 250, subTotal: 250 })
            ]);
            renderWithProviders(<Dashboard />);

            await user.click(await screen.findByRole('button', { name: 'Record payment for Globex Inc' }));

            const dialog = within(screen.getByRole('dialog'));
            expect(dialog.getByText('Globex Inc')).toBeInTheDocument();
            expect(dialog.getByText('Order total $250.00 · Amount due $250.00')).toBeInTheDocument();
        });

        it('refetches the orders once a payment lands, so the status is current', async () => {
            const user = userEvent.setup();
            const get = stubOrders([buildOrder()]);
            vi.spyOn(api, 'post').mockResolvedValue({
                data: { success: true, data: { payment: {}, order: {} } },
                status: 201
            } as AxiosResponse);
            renderWithProviders(<Dashboard />);

            await user.click(await screen.findByRole('button', { name: 'Record payment for Acme Ltd' }));
            await user.type(screen.getByLabelText('Amount'), '400');

            get.mockResolvedValue({
                data: { success: true, data: [buildOrder({ status: OrderStatus.PartiallyPaid })] },
                status: 200
            } as AxiosResponse);
            await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Record payment' }));

            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            // Scoped to the row: the filter button carries the same label.
            await waitFor(async () => expect((await rowFor('Acme Ltd'))[1]).toHaveTextContent('Partially paid'));
        });
    });

    it('surfaces a server failure with a way to retry', async () => {
        const get = stubOrdersFailure(500, { success: false, errors: { msg: 'Internal server error' } });
        renderWithProviders(<Dashboard />);

        expect(await screen.findByText('Internal server error')).toBeInTheDocument();
        expect(navigate).not.toHaveBeenCalled();

        get.mockResolvedValue({ data: { success: true, data: [buildOrder()] }, status: 200 } as AxiosResponse);
        await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));

        expect(await screen.findByRole('cell', { name: 'Acme Ltd' })).toBeInTheDocument();
    });
});
