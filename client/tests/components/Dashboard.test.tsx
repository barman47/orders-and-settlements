import type { ReactNode } from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axios, { AxiosError, type AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({
    useNavigate: () => navigate,
    Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>
}));

import Dashboard from '../../src/components/Dashboard';
import { OrderStatus, type Order } from '../../src/types';
import { renderWithProviders } from '../helpers/render';

const buildOrder = (overrides: Partial<Order> = {}): Order => ({
    _id: 'order-1',
    customer: 'Acme Ltd',
    // Far enough out that the suite does not turn these orders overdue over time.
    dueDate: '2099-01-01T00:00:00.000Z',
    lineItems: [{ _id: 'line-1', description: 'Widget', quantity: 2, unitPrice: 500 }],
    status: OrderStatus.Pending,
    subTotal: 1000,
    total: 1000,
    user: 'user-1',
    ...overrides
});

const stubOrders = (orders: Order[]) =>
    vi.spyOn(axios, 'get').mockResolvedValue({
        data: { success: true, data: orders, count: orders.length },
        status: 200
    } as AxiosResponse);

const stubOrdersFailure = (status: number, body: unknown) =>
    vi.spyOn(axios, 'get').mockRejectedValue(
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
    });

    it('requests the orders with the session cookie attached', async () => {
        const get = stubOrders([]);
        renderWithProviders(<Dashboard />);

        await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
        expect(get).toHaveBeenCalledWith('/api/v1/orders', { withCredentials: true });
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
        stubOrders([buildOrder({ status: OrderStatus.Paid })]);
        renderWithProviders(<Dashboard />);

        const cells = await rowFor('Acme Ltd');

        expect(cells[4]).toHaveTextContent('$1,000.00');
        expect(cells[5]).toHaveTextContent('$0.00');
    });

    it('marks a lapsed order overdue even though the API still calls it pending', async () => {
        stubOrders([buildOrder({ dueDate: '2020-01-01T00:00:00.000Z' })]);
        renderWithProviders(<Dashboard />);

        const cells = await rowFor('Acme Ltd');

        expect(cells[1]).toHaveTextContent('Overdue');
    });

    it('shows a dash, not a guess, where the API exposes no payment total', async () => {
        stubOrders([buildOrder({ status: OrderStatus.PartiallyPaid })]);
        renderWithProviders(<Dashboard />);

        const cells = await rowFor('Acme Ltd');

        expect(cells[4]).toHaveTextContent('—');
        expect(cells[5]).toHaveTextContent('—');
        expect(await screen.findByText(/no orders endpoint returns payment totals/i)).toBeInTheDocument();
    });

    it('filters the table by status', async () => {
        const user = userEvent.setup();
        stubOrders([
            buildOrder({ _id: '1', customer: 'Acme Ltd', status: OrderStatus.Pending }),
            buildOrder({ _id: '2', customer: 'Globex Inc', status: OrderStatus.Paid })
        ]);
        renderWithProviders(<Dashboard />);

        expect(await screen.findByRole('cell', { name: 'Acme Ltd' })).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Paid' }));

        await waitFor(() => expect(screen.queryByRole('cell', { name: 'Acme Ltd' })).not.toBeInTheDocument());
        expect(screen.getByRole('cell', { name: 'Globex Inc' })).toBeInTheDocument();
    });

    it('orders the soonest due date first', async () => {
        stubOrders([
            buildOrder({ _id: '1', customer: 'Later Ltd', dueDate: '2099-06-01T00:00:00.000Z' }),
            buildOrder({ _id: '2', customer: 'Sooner Ltd', dueDate: '2099-01-01T00:00:00.000Z' })
        ]);
        renderWithProviders(<Dashboard />);

        await screen.findByRole('cell', { name: 'Sooner Ltd' });
        const customers = screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent);

        expect(customers).toEqual(['Sooner Ltd', 'Later Ltd']);
    });

    it('invites the user to create one when there are no orders', async () => {
        stubOrders([]);
        renderWithProviders(<Dashboard />);

        expect(await screen.findByText(/no orders yet/i)).toBeInTheDocument();
    });

    it('distinguishes an empty filter from an empty account', async () => {
        const user = userEvent.setup();
        stubOrders([buildOrder({ status: OrderStatus.Pending })]);
        renderWithProviders(<Dashboard />);

        await screen.findByRole('cell', { name: 'Acme Ltd' });
        await user.click(screen.getByRole('button', { name: 'Paid' }));

        expect(await screen.findByText(/no orders match this filter/i)).toBeInTheDocument();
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
            vi.spyOn(axios, 'post').mockResolvedValue({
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
