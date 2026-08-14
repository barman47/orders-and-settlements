import { Document, Types } from 'mongoose';

export const PaymentStatus = {
    Paid: 'paid',
    Refunded: 'refunded'
} as const;

export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const PAYMENT_STATUS_VALUES = Object.values(PaymentStatus) as PaymentStatus[];

export interface Payment {
    _id: Types.ObjectId;
    amount: number;
    date: Date;
    status: PaymentStatus;
    note?: string;
    orderId: string;
}

export type PaymentDocument = Payment & Document;

export type CreatePaymentPayload = Pick<Payment, 'amount' | 'note' | 'orderId'> & { date?: Date };

export type PaymentOrderIdParams= { orderId: string };
