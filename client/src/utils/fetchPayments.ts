import axios from 'axios';

import type { ApiErrorBody, ApiResponse, Payment } from '../types';

/**
 * GET /payments/:orderId. Ownership is enforced through the order, so an id
 * belonging to somebody else answers 404 rather than leaking anything.
 */
export const fetchPayments = async (orderId: string): Promise<Payment[]> => {
    try {
        const { data } = await axios.get<ApiResponse<Payment[]>>(`/api/v1/payments/${orderId}`, {
            withCredentials: true
        });

        return data.data ?? [];
    } catch (error) {
        if (axios.isAxiosError(error) && error.response) {
            const { msg } = ((error.response.data as ApiResponse<Payment[]> | undefined)?.errors ?? {}) as ApiErrorBody;

            throw new Error(msg ?? 'Could not load the payments. Please try again.', { cause: error });
        }

        throw new Error('Unable to reach the server. Check your connection and try again.', { cause: error });
    }
};

export const paymentsQueryKey = (orderId: string) => ['payments', orderId] as const;

export const totalPaid = (payments: Payment[]): number =>
    payments.reduce((runningTotal, payment) => runningTotal + payment.amount, 0);
