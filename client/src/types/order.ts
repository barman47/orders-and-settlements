import type { Payment } from './payment';

export const OrderStatus = {
    Pending: 'pending',
    PartiallyPaid: 'partially_paid',
    Paid: 'paid',
    Overdue: 'overdue'
} as const;

export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export const ORDER_STATUS_VALUES = Object.values(OrderStatus) as OrderStatus[];

export interface LineItem {
    _id: string;
    description: string;
    quantity: number;
    unitPrice: number;
}

export interface Order {
    _id: string;
    customer: string;
    dueDate: string;
    lineItems: LineItem[];
    status: OrderStatus;
    subTotal: number;
    total: number;
    user: string;
    createdAt?: string;
    updatedAt?: string;

    /* Not sent by the API today — the orders endpoints expose no payment data.
       Declared so the dashboard uses real figures the moment they appear. */
    amountPaid?: number;
    amountDue?: number;
}

export type CreateLineItemPayload = Omit<LineItem, '_id'>;

export type OrderTotals = Pick<Order, 'subTotal' | 'total'>;

export type CreateOrderPayload = Pick<Order, 'customer' | 'dueDate'> & {
    lineItems: CreateLineItemPayload[];
};

export type OrderWithPayments = Order & { payments: Payment[] };

export interface LineItemErrors {
    description?: string;
    quantity?: string;
    unitPrice?: string;
}

export interface CreateOrderErrors {
    customer?: string;
    dueDate?: string;
    lineItems?: LineItemErrors[];
}
