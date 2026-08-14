import { OrderStatus } from '../types';

export const STATUS_LABELS: Record<OrderStatus, string> = {
    [OrderStatus.Pending]: 'Pending',
    [OrderStatus.PartiallyPaid]: 'Partially paid',
    [OrderStatus.Paid]: 'Paid',
    [OrderStatus.Overdue]: 'Overdue'
};

export const STATUS_COLOURS: Record<OrderStatus, 'default' | 'info' | 'success' | 'error'> = {
    [OrderStatus.Pending]: 'default',
    [OrderStatus.PartiallyPaid]: 'info',
    [OrderStatus.Paid]: 'success',
    [OrderStatus.Overdue]: 'error'
};
