import { createFileRoute } from '@tanstack/react-router';

import { pageTitle } from '../utils/pageTitle';

import DashboardPage from '../pages/Dashboard';
import { ORDER_STATUS_VALUES, type OrderStatus } from '../types';

export interface DashboardSearch {
    status?: OrderStatus;
    page?: number;
}

export const Route = createFileRoute('/_authed/dashboard')({
    validateSearch: (search: Record<string, unknown>): DashboardSearch => {
        const status = search.status;

        const page = Number(search.page);

        return {
            ...(ORDER_STATUS_VALUES.includes(status as OrderStatus) ? { status: status as OrderStatus } : {}),
            ...(Number.isInteger(page) && page > 1 ? { page } : {})
        };
    },
    head: () => ({ meta: [{ title: pageTitle('Orders') }] }),
    component: DashboardPage
});
