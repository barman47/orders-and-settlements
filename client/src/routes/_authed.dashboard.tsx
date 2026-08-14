import { createFileRoute } from '@tanstack/react-router';

import DashboardPage from '../pages/Dashboard';
import { ORDER_STATUS_VALUES, type OrderStatus } from '../types';

export interface DashboardSearch {
    status?: OrderStatus;
}

export const Route = createFileRoute('/_authed/dashboard')({
    validateSearch: (search: Record<string, unknown>): DashboardSearch => {
        const status = search.status;

        return ORDER_STATUS_VALUES.includes(status as OrderStatus) ? { status: status as OrderStatus } : {};
    },
    component: DashboardPage
});
