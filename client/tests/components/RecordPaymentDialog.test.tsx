import type { ReactNode } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({
    useNavigate: () => navigate,
    Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>
}));

import RecordPaymentDialog from '../../src/components/RecordPaymentDialog';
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

/**
 * The dialog reads its history and posts the payment through the same
 * `api.request`, so one stub routes both rather than two fighting over it.
 */
const paymentResult = () =>
    ({
        data: { success: true, data: { payment: { _id: 'payment-1' }, order: buildOrder() } },
        status: 201
    }) as AxiosResponse;

const stubApi = ({ history = [], post }: { history?: unknown[]; post?: () => Promise<AxiosResponse> } = {}) =>
    vi.spyOn(api, 'request').mockImplementation((config) =>
        config.method === 'post'
            ? (post ?? (() => Promise.resolve(paymentResult())))()
            : Promise.resolve({
                  data: { success: true, data: history, count: history.length },
                  status: 200
              } as AxiosResponse)
    );

const stubHistory = (payments: unknown[]) => stubApi({ history: payments });

const stubPayment = () => stubApi();

const stubPaymentFailure = (status: number, body: unknown) =>
    stubApi({
        post: () =>
            Promise.reject(
                new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
                    data: body,
                    status
                } as AxiosResponse)
            )
    });

/** Only the payment submissions — the same spy also serves the history GET. */
const postCalls = (spy: ReturnType<typeof stubApi>) =>
    spy.mock.calls.filter(([config]) => config.method === 'post');

const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Record payment' }));

describe('RecordPaymentDialog', () => {
    beforeEach(() => {
        navigate.mockClear();
    });

    it('renders nothing until an order is chosen', () => {
        renderWithProviders(<RecordPaymentDialog order={null} onClose={vi.fn()} />);

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('shows the order total and what is still due', () => {
        renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

        expect(screen.getByText('Acme Ltd')).toBeInTheDocument();
        expect(screen.getByText('Order total $1,000.00 · Amount due $1,000.00')).toBeInTheDocument();
    });

    describe('payment history', () => {
        it('lists what has already been paid, with dates and notes', async () => {
            stubHistory([
                { _id: 'p1', amount: 400, date: '2026-08-01T00:00:00.000Z', status: 'paid', orderId: 'order-1', note: 'Bank transfer' }
            ]);
            renderWithProviders(
                <RecordPaymentDialog order={buildOrder({ status: OrderStatus.PartiallyPaid })} onClose={vi.fn()} />
            );

            expect(await screen.findByText('Payments so far')).toBeInTheDocument();
            expect(screen.getByText('1 Aug 2026 · Bank transfer')).toBeInTheDocument();
            expect(screen.getByText('$400.00')).toBeInTheDocument();
        });

        it('works out the real amount due from the history', async () => {
            stubHistory([
                { _id: 'p1', amount: 400, date: '2026-08-01T00:00:00.000Z', status: 'paid', orderId: 'order-1' }
            ]);
            renderWithProviders(
                <RecordPaymentDialog order={buildOrder({ status: OrderStatus.PartiallyPaid })} onClose={vi.fn()} />
            );

            expect(await screen.findByText('Order total $1,000.00 · Amount due $600.00')).toBeInTheDocument();
        });

        it('says nothing about history when there is none', async () => {
            stubHistory([]);
            renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

            await screen.findByLabelText('Amount');
            expect(screen.queryByText('Payments so far')).not.toBeInTheDocument();
        });
    });

    it('requires an amount before sending anything', async () => {
        const post = stubPayment();
        const user = userEvent.setup();
        renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

        await submit(user);

        expect(await screen.findByText('Payment amount is required')).toBeInTheDocument();
        expect(postCalls(post)).toHaveLength(0);
    });

    it('posts the amount against the order and closes', async () => {
        const post = stubPayment();
        const onClose = vi.fn();
        const user = userEvent.setup();
        renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={onClose} />);

        await user.type(screen.getByLabelText('Amount'), '400');
        await submit(user);

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(post).toHaveBeenCalledWith({
            method: 'post',
            url: '/payments',
            data: { orderId: 'order-1', amount: 400, date: undefined, note: undefined }
        });
    });

    describe('date', () => {
        it('sends the chosen date', async () => {
            const post = stubPayment();
            const user = userEvent.setup();
            renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

            await user.type(screen.getByLabelText('Amount'), '400');
            await user.type(screen.getByLabelText('Date (optional)'), '2026-08-01');
            await submit(user);

            await waitFor(() => expect(postCalls(post)).toHaveLength(1));
            expect(postCalls(post)[0][0].data).toMatchObject({ date: '2026-08-01' });
        });

        it('omits it when left blank, so the API applies its own default', async () => {
            const post = stubPayment();
            const user = userEvent.setup();
            renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

            await user.type(screen.getByLabelText('Amount'), '400');
            await submit(user);

            await waitFor(() => expect(postCalls(post)).toHaveLength(1));
            expect((postCalls(post)[0][0].data as { date?: string }).date).toBeUndefined();
        });

        it('says what leaving it blank will do', () => {
            renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

            expect(screen.getByText('Leave blank to record it as today')).toBeInTheDocument();
        });

        it('stops the picker offering a day that has not happened yet', () => {
            renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

            expect(screen.getByLabelText('Date (optional)')).toHaveAttribute(
                'max',
                new Date().toISOString().slice(0, 10)
            );
        });

        it('refuses a future date before it reaches the API', async () => {
            const post = stubPayment();
            const user = userEvent.setup();
            const tomorrow = new Date();
            tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
            renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

            await user.type(screen.getByLabelText('Amount'), '400');
            await user.type(screen.getByLabelText('Date (optional)'), tomorrow.toISOString().slice(0, 10));
            await submit(user);

            expect(await screen.findByText('Payment date cannot be in the future')).toBeInTheDocument();
            expect(postCalls(post)).toHaveLength(0);
        });
    });

    it('sends a note when one is given', async () => {
        const post = stubPayment();
        const user = userEvent.setup();
        renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

        await user.type(screen.getByLabelText('Amount'), '400');
        await user.type(screen.getByLabelText('Note (optional)'), 'Bank transfer');
        await submit(user);

        await waitFor(() => expect(postCalls(post)).toHaveLength(1));
        expect(postCalls(post)[0][0].data).toMatchObject({ note: 'Bank transfer' });
    });

    it('puts the over-payment limit on the amount field, where it can be acted on', async () => {
        stubPaymentFailure(409, {
            success: false,
            errors: {
                msg: 'Invalid payment amount',
                amount: 'Payment amount 700 cannot be more than 600 (order balance)'
            }
        });
        const onClose = vi.fn();
        const user = userEvent.setup();
        renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={onClose} />);

        await user.type(screen.getByLabelText('Amount'), '700');
        await submit(user);

        expect(
            await screen.findByText('Payment amount 700 cannot be more than 600 (order balance)')
        ).toBeInTheDocument();
        expect(screen.getByText('Invalid payment amount')).toBeInTheDocument();
        // The dialog stays open so the amount can be corrected in place.
        expect(onClose).not.toHaveBeenCalled();
    });

    it('reports an order that is already settled', async () => {
        stubPaymentFailure(409, { success: false, errors: { msg: 'Order already fully paid' } });
        const user = userEvent.setup();
        renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

        await user.type(screen.getByLabelText('Amount'), '1');
        await submit(user);

        expect(await screen.findByText('Order already fully paid')).toBeInTheDocument();
    });

    it('sends an expired session to the login page', async () => {
        stubPaymentFailure(401, { success: false, errors: { msg: 'Authentication required' } });
        const user = userEvent.setup();
        renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

        await user.type(screen.getByLabelText('Amount'), '400');
        await submit(user);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login' }));
    });

    it('reports a reachability problem when the request never lands', async () => {
        stubApi({ post: () => Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK')) });
        const user = userEvent.setup();
        renderWithProviders(<RecordPaymentDialog order={buildOrder()} onClose={vi.fn()} />);

        await user.type(screen.getByLabelText('Amount'), '400');
        await submit(user);

        expect(
            await screen.findByText('Unable to reach the server. Check your connection and try again.')
        ).toBeInTheDocument();
    });
});
