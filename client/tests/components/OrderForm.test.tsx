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

import OrderForm from '../../src/components/OrderForm';
import { OrderStatus, type Order } from '../../src/types';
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

const stubCreate = () =>
    vi.spyOn(axios, 'post').mockResolvedValue({
        data: { success: true, data: { _id: 'order-1' } },
        status: 201
    } as AxiosResponse);

const stubCreateFailure = (status: number, body: unknown) =>
    vi.spyOn(axios, 'post').mockRejectedValue(
        new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
            data: body,
            status
        } as AxiosResponse)
    );

const fillOrder = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText('Customer'), 'Acme Ltd');
    await user.type(screen.getByLabelText('Due date'), '2026-08-19');
    await user.type(screen.getByLabelText('Description'), 'Widget');
    await user.clear(screen.getByLabelText('Qty'));
    await user.type(screen.getByLabelText('Qty'), '2');
    await user.type(screen.getByLabelText('Unit price'), '500');
};

const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Create order' }));

describe('OrderForm editing an existing order', () => {
    const patchStub = () =>
        vi.spyOn(axios, 'patch').mockResolvedValue({
            data: { success: true, data: buildOrder() },
            status: 200
        } as AxiosResponse);

    beforeEach(() => {
        navigate.mockClear();
    });

    it('sends a PATCH to that order, not a POST to the collection', async () => {
        const patch = patchStub();
        const post = vi.spyOn(axios, 'post');
        const user = userEvent.setup();
        renderWithProviders(<OrderForm order={buildOrder()} />);

        await user.clear(screen.getByLabelText('Customer'));
        await user.type(screen.getByLabelText('Customer'), 'Globex Inc');
        await user.click(screen.getByRole('button', { name: 'Save changes' }));

        await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
        expect(post).not.toHaveBeenCalled();

        const [url, payload] = patch.mock.calls[0];
        expect(url).toBe('/api/v1/orders/order-1');
        expect(payload).toEqual({
            customer: 'Globex Inc',
            dueDate: '2099-01-01',
            lineItems: [{ description: 'Widget', quantity: 2, unitPrice: 500 }]
        });
        // Server-owned: the API rejects a payload carrying either.
        expect(payload).not.toHaveProperty('status');
        expect(payload).not.toHaveProperty('total');
    });

    it('returns to the order once saved', async () => {
        patchStub();
        const user = userEvent.setup();
        renderWithProviders(<OrderForm order={buildOrder()} />);

        await user.click(screen.getByRole('button', { name: 'Save changes' }));

        await waitFor(() =>
            expect(navigate).toHaveBeenCalledWith({ to: '/orders/$orderId', params: { orderId: 'order-1' } })
        );
    });

    it('surfaces the API refusing to change a settled order', async () => {
        vi.spyOn(axios, 'patch').mockRejectedValue(
            new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
                data: { success: false, errors: { msg: 'Order already fully paid for' } },
                status: 409
            } as AxiosResponse)
        );
        const user = userEvent.setup();
        renderWithProviders(<OrderForm order={buildOrder()} />);

        await user.click(screen.getByRole('button', { name: 'Save changes' }));

        expect(await screen.findByText('Order already fully paid for')).toBeInTheDocument();
        expect(navigate).not.toHaveBeenCalled();
    });

    it('validates the edited values before sending them', async () => {
        const patch = patchStub();
        const user = userEvent.setup();
        renderWithProviders(<OrderForm order={buildOrder()} />);

        await user.clear(screen.getByLabelText('Customer'));
        await user.click(screen.getByRole('button', { name: 'Save changes' }));

        expect(await screen.findByText('Order customer is required')).toBeInTheDocument();
        expect(patch).not.toHaveBeenCalled();
    });

    it('can add a line item to an existing order', async () => {
        const patch = patchStub();
        const user = userEvent.setup();
        renderWithProviders(<OrderForm order={buildOrder()} />);

        await user.click(screen.getByRole('button', { name: 'Add line item' }));
        await user.type(screen.getAllByLabelText('Description')[1], 'Consulting');
        await user.clear(screen.getAllByLabelText('Qty')[1]);
        await user.type(screen.getAllByLabelText('Qty')[1], '3');
        await user.type(screen.getAllByLabelText('Unit price')[1], '150');

        expect(screen.getByText('Total $1,450.00')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Save changes' }));

        await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
        expect((patch.mock.calls[0][1] as { lineItems: unknown[] }).lineItems).toHaveLength(2);
    });
});

describe('OrderForm', () => {
    beforeEach(() => {
        navigate.mockClear();
        renderWithProviders(<OrderForm />);
    });

    describe('line items', () => {
        it('starts with a single row that cannot be removed', () => {
            expect(screen.getAllByLabelText('Description')).toHaveLength(1);
            expect(screen.getByRole('button', { name: 'Remove line 1' })).toBeDisabled();
        });

        it('adds and removes rows', async () => {
            const user = userEvent.setup();

            await user.click(screen.getByRole('button', { name: 'Add line item' }));
            expect(screen.getAllByLabelText('Description')).toHaveLength(2);

            await user.click(screen.getByRole('button', { name: 'Remove line 2' }));
            expect(screen.getAllByLabelText('Description')).toHaveLength(1);
        });

        it('keeps the values of the rows either side of a removal', async () => {
            const user = userEvent.setup();

            await user.type(screen.getByLabelText('Description'), 'First');
            await user.click(screen.getByRole('button', { name: 'Add line item' }));
            await user.type(screen.getAllByLabelText('Description')[1], 'Second');
            await user.click(screen.getByRole('button', { name: 'Add line item' }));
            await user.type(screen.getAllByLabelText('Description')[2], 'Third');

            await user.click(screen.getByRole('button', { name: 'Remove line 2' }));

            const descriptions = screen.getAllByLabelText('Description').map((input) => (input as HTMLInputElement).value);
            expect(descriptions).toEqual(['First', 'Third']);
        });
    });

    describe('totals', () => {
        it('computes the line total, subtotal and total as the user types', async () => {
            const user = userEvent.setup();

            await user.clear(screen.getByLabelText('Qty'));
            await user.type(screen.getByLabelText('Qty'), '2');
            await user.type(screen.getByLabelText('Unit price'), '500');

            expect(screen.getByLabelText('Line 1 total')).toHaveTextContent('$1,000.00');
            expect(screen.getByText('Subtotal $1,000.00')).toBeInTheDocument();
            expect(screen.getByText('Total $1,000.00')).toBeInTheDocument();
        });

        it('adds up across several lines', async () => {
            const user = userEvent.setup();

            await user.clear(screen.getByLabelText('Qty'));
            await user.type(screen.getByLabelText('Qty'), '2');
            await user.type(screen.getByLabelText('Unit price'), '500');

            await user.click(screen.getByRole('button', { name: 'Add line item' }));
            await user.clear(screen.getAllByLabelText('Qty')[1]);
            await user.type(screen.getAllByLabelText('Qty')[1], '3');
            await user.type(screen.getAllByLabelText('Unit price')[1], '150');

            expect(screen.getByText('Total $1,450.00')).toBeInTheDocument();
        });
    });

    describe('validation', () => {
        it('reports the missing fields and sends nothing', async () => {
            const post = stubCreate();
            const user = userEvent.setup();

            await user.clear(screen.getByLabelText('Qty'));
            await submit(user);

            expect(await screen.findByText('Order customer is required')).toBeInTheDocument();
            expect(screen.getByText('Order due date is required')).toBeInTheDocument();
            expect(screen.getByText('Line item description is required')).toBeInTheDocument();
            expect(screen.getByText('Unit price is required')).toBeInTheDocument();
            expect(post).not.toHaveBeenCalled();
        });

        it('pins a row error to that row only', async () => {
            const post = stubCreate();
            const user = userEvent.setup();

            await fillOrder(user);
            await user.click(screen.getByRole('button', { name: 'Add line item' }));
            await submit(user);

            // Row 2 is untouched and therefore missing everything.
            expect(await screen.findByText('Line item description is required')).toBeInTheDocument();
            expect(post).not.toHaveBeenCalled();
        });
    });

    describe('submission', () => {
        it('posts only what the API accepts, and never the totals', async () => {
            const post = stubCreate();
            const user = userEvent.setup();

            await fillOrder(user);
            await submit(user);

            await waitFor(() => expect(post).toHaveBeenCalledTimes(1));

            const [url, payload, options] = post.mock.calls[0];
            expect(url).toBe('/api/v1/orders');
            expect(payload).toEqual({
                customer: 'Acme Ltd',
                dueDate: '2026-08-19',
                lineItems: [{ description: 'Widget', quantity: 2, unitPrice: 500 }]
            });
            // subTotal and total are server-owned; sending them would be ignored
            // at best and misleading at worst.
            expect(payload).not.toHaveProperty('subTotal');
            expect(payload).not.toHaveProperty('total');
            expect(options).toEqual(expect.objectContaining({ withCredentials: true }));
        });

        it('returns to the dashboard once the order is created', async () => {
            stubCreate();
            const user = userEvent.setup();

            await fillOrder(user);
            await submit(user);

            await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }));
        });

        it('places the API line-item errors on the right rows', async () => {
            stubCreateFailure(400, {
                success: false,
                errors: {
                    msg: 'Invalid order data',
                    lineItems: [{}, { unitPrice: 'Unit price is required' }]
                }
            });
            const user = userEvent.setup();

            await fillOrder(user);
            await user.click(screen.getByRole('button', { name: 'Add line item' }));
            await user.type(screen.getAllByLabelText('Description')[1], 'Second');
            await user.clear(screen.getAllByLabelText('Qty')[1]);
            await user.type(screen.getAllByLabelText('Qty')[1], '1');
            await user.type(screen.getAllByLabelText('Unit price')[1], '5');
            await submit(user);

            expect(await screen.findByText('Invalid order data')).toBeInTheDocument();

            const secondRow = screen.getAllByLabelText('Unit price')[1].closest('.MuiFormControl-root') as HTMLElement;
            expect(within(secondRow).getByText('Unit price is required')).toBeInTheDocument();
            expect(navigate).not.toHaveBeenCalled();
        });

        it('sends an expired session to the login page', async () => {
            stubCreateFailure(401, { success: false, errors: { msg: 'Authentication required' } });
            const user = userEvent.setup();

            await fillOrder(user);
            await submit(user);

            await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login' }));
            expect(screen.queryByText('Authentication required')).not.toBeInTheDocument();
        });

        it('reports a reachability problem when the request never lands', async () => {
            vi.spyOn(axios, 'post').mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'));
            const user = userEvent.setup();

            await fillOrder(user);
            await submit(user);

            expect(
                await screen.findByText('Unable to reach the server. Check your connection and try again.')
            ).toBeInTheDocument();
            expect(navigate).not.toHaveBeenCalled();
        });
    });
});
