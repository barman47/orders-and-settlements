import axios from 'axios';

import type { ApiErrorBody, ApiResponse, OrderWithPayments } from '../types';
import { toCsv } from './csv';
import { summariseOrder } from './orderSummary';
import { totalPaid } from './fetchPayments';

export const fetchOrdersForExport = async (from: string, to: string): Promise<OrderWithPayments[]> => {
    try {
        const { data } = await axios.get<ApiResponse<OrderWithPayments[]>>('/api/v1/orders/export', {
            withCredentials: true,
            params: { from, to }
        });

        return data.data ?? [];
    } catch (error) {
        if (axios.isAxiosError(error) && error.response) {
            const { msg } = ((error.response.data as ApiResponse<OrderWithPayments[]> | undefined)?.errors ??
                {}) as ApiErrorBody;

            throw new Error(msg ?? 'Could not export those orders. Please try again.', { cause: error });
        }

        throw new Error('Unable to reach the server. Check your connection and try again.', { cause: error });
    }
};

export const EXPORT_HEADERS = [
    'Order ID',
    'Customer',
    'Status',
    // The range filters on this, so the file has to show it.
    'Created',
    'Due date',
    'Order total',
    'Amount paid',
    'Amount due',
    'Payment date',
    'Payment amount',
    'Payment note'
];

const isoDay = (value: string): string => value.slice(0, 10);

/**
 * One row per payment, with the order repeated alongside each — the flat shape a
 * spreadsheet can filter and pivot. An order with no payments still gets a row,
 * with the payment columns empty, so nothing in the range goes unlisted.
 */
export const toExportRows = (orders: OrderWithPayments[]): unknown[][] =>
    orders.flatMap((order) => {
        const summary = summariseOrder({ ...order, amountPaid: totalPaid(order.payments) });
        const orderColumns = [
            order._id,
            order.customer,
            summary.status,
            // Optional on the type, always sent by the API.
            order.createdAt ? isoDay(order.createdAt) : '',
            isoDay(order.dueDate),
            order.total,
            summary.amountPaid,
            summary.amountDue
        ];

        if (order.payments.length === 0) {
            return [[...orderColumns, '', '', '']];
        }

        return order.payments.map((payment) => [
            ...orderColumns,
            isoDay(payment.date),
            payment.amount,
            payment.note ?? ''
        ]);
    });

export const buildOrdersCsv = (orders: OrderWithPayments[]): string =>
    toCsv(EXPORT_HEADERS, toExportRows(orders));

export const exportFilename = (from: string, to: string): string => `orders-${from}-to-${to}.csv`;
