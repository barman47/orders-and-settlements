import type { Payment } from '../types';
import { apiRequest } from './api';

/**
 * GET /payments/:orderId. Ownership is enforced through the order, so an id
 * belonging to somebody else answers 404 rather than leaking anything.
 */
export const fetchPayments = async (orderId: string): Promise<Payment[]> =>
    (await apiRequest<Payment[]>(
        { method: 'get', url: `/payments/${orderId}` },
        'Could not load the payments. Please try again.'
    )) ?? [];

export const paymentsQueryKey = (orderId: string) => ['payments', orderId] as const;

export const totalPaid = (payments: Payment[]): number =>
    payments.reduce((runningTotal, payment) => runningTotal + payment.amount, 0);
