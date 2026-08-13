import type { Order } from './order';

export const PaymentStatus = {
    Paid: 'paid',
    Refunded: 'refunded'
} as const;

export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export interface Payment {
    _id: string;
    amount: number;
    date: string;
    status: PaymentStatus;
    note?: string;
    orderId: string;
}

export type CreatePaymentPayload = Pick<Payment, 'amount' | 'note' | 'orderId'> & { date?: string };

export interface CreatePaymentResult {
    payment: Payment;
    order: Order;
}

export interface CreatePaymentErrors {
    amount?: string;
    date?: string;
    orderId?: string;
}
