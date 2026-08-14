import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }));

import DeleteOrderDialog from '../../src/components/DeleteOrderDialog';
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

const stubDelete = () =>
    vi.spyOn(api, 'request').mockResolvedValue({ data: { success: true }, status: 200 } as AxiosResponse);

const stubDeleteFailure = (status: number, body: unknown) =>
    vi.spyOn(api, 'request').mockRejectedValue(
        new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
            data: body,
            status
        } as AxiosResponse)
    );

const confirm = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Delete order' }));

describe('DeleteOrderDialog', () => {
    beforeEach(() => {
        navigate.mockClear();
    });

    it('renders nothing until an order is chosen', () => {
        renderWithProviders(<DeleteOrderDialog order={null} onClose={vi.fn()} />);

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('warns that the payment history goes too', () => {
        renderWithProviders(<DeleteOrderDialog order={buildOrder()} onClose={vi.fn()} />);

        expect(screen.getByText(/acme ltd and everything recorded against it/i)).toBeInTheDocument();
        expect(screen.getByText(/including its payment history/i)).toBeInTheDocument();
        expect(screen.getByText(/cannot be undone/i)).toBeInTheDocument();
    });

    it('deletes nothing until it is confirmed', async () => {
        const remove = stubDelete();
        const onClose = vi.fn();
        const user = userEvent.setup();
        renderWithProviders(<DeleteOrderDialog order={buildOrder()} onClose={onClose} />);

        await user.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(remove).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
    });

    it('sends the delete for that order', async () => {
        const remove = stubDelete();
        const user = userEvent.setup();
        renderWithProviders(<DeleteOrderDialog order={buildOrder()} onClose={vi.fn()} />);

        await confirm(user);

        await waitFor(() =>
            expect(remove).toHaveBeenCalledWith({ method: 'delete', url: '/orders/order-1' })
        );
    });

    it('returns to the dashboard once it is gone', async () => {
        stubDelete();
        const user = userEvent.setup();
        renderWithProviders(<DeleteOrderDialog order={buildOrder()} onClose={vi.fn()} />);

        await confirm(user);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }));
    });

    it('keeps the dialog open and explains a refusal', async () => {
        stubDeleteFailure(404, { success: false, errors: { msg: 'No order found with id order-1' } });
        const user = userEvent.setup();
        renderWithProviders(<DeleteOrderDialog order={buildOrder()} onClose={vi.fn()} />);

        await confirm(user);

        expect(await screen.findByText('No order found with id order-1')).toBeInTheDocument();
        expect(navigate).not.toHaveBeenCalled();
    });

    it('sends an expired session to the login page', async () => {
        stubDeleteFailure(401, { success: false, errors: { msg: 'Authentication required' } });
        const user = userEvent.setup();
        renderWithProviders(<DeleteOrderDialog order={buildOrder()} onClose={vi.fn()} />);

        await confirm(user);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login' }));
    });

    it('reports a reachability problem when the request never lands', async () => {
        vi.spyOn(api, 'request').mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'));
        const user = userEvent.setup();
        renderWithProviders(<DeleteOrderDialog order={buildOrder()} onClose={vi.fn()} />);

        await confirm(user);

        expect(
            await screen.findByText('Unable to reach the server. Check your connection and try again.')
        ).toBeInTheDocument();
    });
});
