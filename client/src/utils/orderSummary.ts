import { OrderStatus, type Order } from '../types';

export interface OrderSummary {
    /** What to show: the stored status, corrected for a due date that has passed. */
    status: OrderStatus;
    /** `null` where the API exposes no way to know the figure. */
    amountPaid: number | null;
    amountDue: number | null;
}

/**
 * The API only recomputes status when a payment is recorded, so an order with no
 * payments at all stays `pending` forever, however late it gets. The due date is
 * on the order, so the lapse is derivable here.
 */
export const isOverdue = (order: Order, now: Date = new Date()): boolean =>
    order.status !== OrderStatus.Paid && new Date(order.dueDate).getTime() < now.getTime();

/**
 * Amounts come from the stored status, not the displayed one: `pending` is the
 * API's way of saying no payment exists, and `paid` that the total is settled.
 * `partially_paid` and `overdue` both imply some payment of an amount no orders
 * endpoint returns, so they resolve to `null` rather than to a fabricated number.
 */
export const summariseOrder = (order: Order, now: Date = new Date()): OrderSummary => {
    const amountPaid =
        order.amountPaid ??
        (order.status === OrderStatus.Paid ? order.total : order.status === OrderStatus.Pending ? 0 : null);

    return {
        status: isOverdue(order, now) ? OrderStatus.Overdue : order.status,
        amountPaid,
        amountDue: order.amountDue ?? (amountPaid === null ? null : order.total - amountPaid)
    };
};
