import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import { type AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { queryClient } from '../../src/queryClient';
import { routeTree } from '../../src/routeTree.gen';
import { OrderStatus, type Order } from '../../src/types';
import { api } from '../../src/utils/api';

/**
 * The only tests that drive the real router. Every other suite mocks
 * @tanstack/react-router and renders a component directly, which cannot see
 * whether a URL actually reaches that component — the bug this file exists for.
 */
const order: Order = {
    _id: 'order-1',
    customer: 'Acme Ltd',
    dueDate: '2099-01-01T00:00:00.000Z',
    lineItems: [{ _id: 'line-1', description: 'Widget', quantity: 2, unitPrice: 500 }],
    status: OrderStatus.Pending,
    subTotal: 1000,
    total: 1000,
    user: 'user-1'
};

const stubApi = () =>
    vi.spyOn(api, 'request').mockImplementation(({ url = '' }) => {
        if (url.startsWith('/auth/me')) {
            return Promise.resolve({ data: { success: true, data: { _id: 'user-1', email: 'jane@example.com' } }, status: 200 } as AxiosResponse);
        }

        if (url.startsWith('/payments/')) {
            return Promise.resolve({ data: { success: true, data: [], count: 0 }, status: 200 } as AxiosResponse);
        }

        if (url.startsWith('/orders/')) {
            return Promise.resolve({ data: { success: true, data: order }, status: 200 } as AxiosResponse);
        }

        return Promise.resolve({ data: { success: true, data: [order], count: 1 }, status: 200 } as AxiosResponse);
    });

const renderAt = async (path: string) => {
    const router = createRouter({
        routeTree,
        history: createMemoryHistory({ initialEntries: [path] })
    });

    render(
        <QueryClientProvider client={queryClient}>
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            <RouterProvider router={router as any} />
        </QueryClientProvider>
    );
};

describe('the order routes', () => {
    beforeEach(() => {
        queryClient.clear();
        stubApi();
    });

    it('renders the order detail page at /orders/:id', async () => {
        await renderAt('/orders/order-1');

        expect(await screen.findByRole('heading', { name: 'Acme Ltd' })).toBeInTheDocument();
    });

    it('renders the edit form at /orders/:id/edit, not the detail page', async () => {
        await renderAt('/orders/order-1/edit');

        // Previously this URL matched the detail route as a parent, and since
        // OrderDetail has no <Outlet /> the edit form never appeared.
        expect(await screen.findByRole('heading', { name: 'Edit order' })).toBeInTheDocument();
        expect(screen.getByLabelText('Customer')).toHaveValue('Acme Ltd');
    });

    it('keeps /orders/new on the create form rather than treating new as an id', async () => {
        await renderAt('/orders/new');

        expect(await screen.findByRole('heading', { name: 'New order' })).toBeInTheDocument();
    });

    it('renders the dashboard at /dashboard', async () => {
        await renderAt('/dashboard');

        expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    });

    describe('page titles', () => {
        it.each([
            ['/dashboard', 'Orders · Orders & Settlements'],
            ['/orders/new', 'New order · Orders & Settlements'],
            ['/orders/order-1', 'Order · Orders & Settlements'],
            ['/orders/order-1/edit', 'Edit order · Orders & Settlements']
        ])('sets the document title at %s', async (path, expected) => {
            await renderAt(path);

            // `head` on a route does nothing unless <HeadContent /> is rendered,
            // so this is really a test that the two are wired together.
            await waitFor(() => expect(document.title).toBe(expected));
        });
    });
});
