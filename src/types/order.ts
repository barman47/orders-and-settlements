import { Document, Types } from 'mongoose';

import { CreateLineItemPayload, LineItem } from './line-item';
import { Payment } from './payment';

export const OrderStatus = {
    Pending: 'pending',
    PartiallyPaid: 'partially_paid',
    Paid: 'paid',
    Overdue: 'overdue'
} as const;

export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const ORDER_STATUS_VALUES = Object.values(OrderStatus) as OrderStatus[];

export type Order = {
    _id: Types.ObjectId | string;
    customer: string;
    dueDate: Date;
    lineItems: LineItem[];
    status: OrderStatus;
    subTotal: number;
    total: number;
    user: Types.ObjectId;
    createdAt: Date;
};

export type OrderDocument = Order & Document;

export type CreateOrderPayload = Pick<Order, 'customer' | 'dueDate' | 'user'> & { lineItems: CreateLineItemPayload[]; };

export type UpdateOrderPayload = Pick<Order, 'customer' | 'dueDate'> & { lineItems: CreateLineItemPayload[]; };

export type OrderTotals = Pick<Order, 'subTotal' | 'total'>;

export type OrderIdParams = { id: string };

export type GetOrdersQuery = { status?: OrderStatus; page?: number; limit?: number };

/** What the service hands back: one page, and how many there are in total. */
export interface PaginatedOrders {
    orders: OrderWithPayments[];
    total: number;
    page: number;
    limit: number;
}

export type ExportOrdersQuery = { from?: string; to?: string };

export type OrderWithPayments = Order & { payments: Payment[] };
