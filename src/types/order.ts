import { Types } from 'mongoose';

import { LineItem } from './line-item';

export const OrderStatus = {
    Penging: 'pending',
    PartiallyPaid: 'partially_paid',
    Paid: 'paid',
    Overdue: 'overdue'
};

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
};

