import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axios, { AxiosError, type AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }));

import ExportOrdersDialog from '../../src/components/ExportOrdersDialog';
import { OrderStatus, type OrderWithPayments } from '../../src/types';
import { renderWithProviders } from '../helpers/render';

const buildOrder = (overrides: Partial<OrderWithPayments> = {}): OrderWithPayments => ({
    _id: 'order-1',
    customer: 'Acme Ltd',
    dueDate: '2099-06-30T00:00:00.000Z',
    lineItems: [{ _id: 'line-1', description: 'Widget', quantity: 2, unitPrice: 500 }],
    status: OrderStatus.Pending,
    subTotal: 1000,
    total: 1000,
    user: 'user-1',
    createdAt: '2026-06-02T09:00:00.000Z',
    payments: [],
    ...overrides
});

const stubExport = (orders: OrderWithPayments[]) =>
    vi.spyOn(axios, 'get').mockResolvedValue({
        data: { success: true, data: orders, count: orders.length },
        status: 200
    } as AxiosResponse);

const stubExportFailure = (status: number, body: unknown) =>
    vi.spyOn(axios, 'get').mockRejectedValue(
        new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
            data: body,
            status
        } as AxiosResponse)
    );

/** Captures what the browser was asked to download. */
const captureDownload = () => {
    const clicked: { href?: string; download?: string } = {};
    const createObjectURL = vi.fn(() => 'blob:generated');

    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        clicked.href = this.href;
        clicked.download = this.download;
    });

    return { clicked, createObjectURL };
};

const download = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Download CSV' }));

describe('ExportOrdersDialog', () => {
    beforeEach(() => {
        navigate.mockClear();
    });

    it('renders nothing while closed', () => {
        renderWithProviders(<ExportOrdersDialog open={false} onClose={vi.fn()} />);

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('opens with a range already filled in', () => {
        renderWithProviders(<ExportOrdersDialog open onClose={vi.fn()} />);

        // Two empty boxes would make the common case work for the user.
        expect(screen.getByLabelText('From')).not.toHaveValue('');
        expect(screen.getByLabelText('To')).toHaveValue(new Date().toISOString().slice(0, 10));
    });

    it('asks the API for that range', async () => {
        const get = stubExport([buildOrder()]);
        captureDownload();
        const user = userEvent.setup();
        renderWithProviders(<ExportOrdersDialog open onClose={vi.fn()} />);

        const from = (screen.getByLabelText('From') as HTMLInputElement).value;
        const to = (screen.getByLabelText('To') as HTMLInputElement).value;
        await download(user);

        await waitFor(() =>
            expect(get).toHaveBeenCalledWith('/api/v1/orders/export', {
                withCredentials: true,
                params: { from, to }
            })
        );
    });

    it('hands the browser a csv named after the range, then closes', async () => {
        stubExport([buildOrder()]);
        const { clicked, createObjectURL } = captureDownload();
        const onClose = vi.fn();
        const user = userEvent.setup();
        renderWithProviders(<ExportOrdersDialog open onClose={onClose} />);

        const from = (screen.getByLabelText('From') as HTMLInputElement).value;
        const to = (screen.getByLabelText('To') as HTMLInputElement).value;
        await download(user);

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(createObjectURL).toHaveBeenCalled();
        expect(clicked.download).toBe(`orders-${from}-to-${to}.csv`);
    });

    it('says so rather than downloading an empty file when nothing was created', async () => {
        stubExport([]);
        const { createObjectURL } = captureDownload();
        const onClose = vi.fn();
        const user = userEvent.setup();
        renderWithProviders(<ExportOrdersDialog open onClose={onClose} />);

        await download(user);

        expect(await screen.findByText(/no orders were created between those dates/i)).toBeInTheDocument();
        expect(createObjectURL).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('refuses a backwards range before asking the API', async () => {
        const get = stubExport([buildOrder()]);
        const user = userEvent.setup();
        renderWithProviders(<ExportOrdersDialog open onClose={vi.fn()} />);

        await user.clear(screen.getByLabelText('To'));
        await user.type(screen.getByLabelText('To'), '2020-01-01');

        expect(screen.getByText('The end date cannot be before the start date')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
        expect(get).not.toHaveBeenCalled();
    });

    it('surfaces a failure and stays open', async () => {
        stubExportFailure(400, { success: false, errors: { msg: 'Invalid export range' } });
        const onClose = vi.fn();
        const user = userEvent.setup();
        renderWithProviders(<ExportOrdersDialog open onClose={onClose} />);

        await download(user);

        expect(await screen.findByText('Invalid export range')).toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('sends an expired session to the login page', async () => {
        stubExportFailure(401, { success: false, errors: { msg: 'Authentication required' } });
        const user = userEvent.setup();
        renderWithProviders(<ExportOrdersDialog open onClose={vi.fn()} />);

        await download(user);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login' }));
    });
});
