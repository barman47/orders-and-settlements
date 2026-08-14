import { ClientSession, PipelineStage, QueryFilter, Types } from 'mongoose';

import OrderModel from '@app/models/Order';
import PaymentModel from '@app/models/Payment';
import {
    CreateOrderPayload,
    GetOrdersQuery,
    PaginatedOrders,
    LineItem,
    Order,
    OrderDocument,
    OrderStatus,
    OrderTotals,
    OrderWithPayments,
    UpdateOrderPayload
} from '@app/types';
import { ConflictError } from '@app/utils/AppError';
import formatNumber from '@app/utils/formatNumber';
import { DEFAULT_ORDERS_LIMIT, DEFAULT_ORDERS_PAGE } from '@app/utils/constants';

class OrderService {
    async createOrder (order: CreateOrderPayload): Promise<OrderDocument> {
        return OrderModel.create(order);
    }

    async getOrder(orderId: string, userId: string): Promise<Order | null> {
        return await OrderModel.findOne({ _id:  orderId, user: userId }).lean();
    }

    private toUserId(userId: string): Types.ObjectId {
        return OrderModel.schema.path('user').cast(userId) as Types.ObjectId;
    }

    private paymentsLookup(): PipelineStage.Lookup {
        return {
            $lookup: {
                from: PaymentModel.collection.name,
                let: { orderId: { $toString: '$_id' } },
                pipeline: [{ $match: { $expr: { $eq: ['$orderId', '$$orderId'] } } }, { $sort: { date: 1 } }],
                as: 'payments'
            }
        };
    }

    /**
     * One page of orders, with the payments joined and the total alongside.
     *
     * The sort is server-side and has to be: paging without a stable order lets
     * the same order appear on two pages, or none. `_id` breaks ties, because
     * due dates are not unique.
     *
     * `$facet` runs the page and the count over the same matched set, so the two
     * cannot disagree — and it is one round trip rather than two.
     */
    async getOrders(userId: string, filters: GetOrdersQuery = {}): Promise<PaginatedOrders> {
        const page = filters.page ?? DEFAULT_ORDERS_PAGE;
        const limit = filters.limit ?? DEFAULT_ORDERS_LIMIT;

        const [result] = await OrderModel.aggregate<{
            orders: OrderWithPayments[];
            total: { count: number }[];
        }>([
            { $match: { user: this.toUserId(userId), ...this.statusFilter(filters.status) } },
            { $sort: { dueDate: 1, _id: 1 } },
            {
                $facet: {
                    orders: [{ $skip: (page - 1) * limit }, { $limit: limit }, this.paymentsLookup()],
                    total: [{ $count: 'count' }]
                }
            }
        ]);

        return {
            orders: result?.orders ?? [],
            total: result?.total[0]?.count ?? 0,
            page,
            limit
        };
    }

    /**
     * Matches the status a client *displays*, which is not always the one
     * stored. `status` is only recomputed when a payment is recorded, so an
     * order with no payments stays `pending` however late it gets — while the
     * dashboard shows it as overdue. Filtering on the stored value alone would
     * return nothing for "overdue" and wrongly include lapsed orders in
     * "pending", so the due date is part of every clause below.
     */
    private statusFilter(status?: OrderStatus, now: Date = new Date()): QueryFilter<OrderDocument> {
        if (!status) {
            return {};
        }

        // Settled is settled; a due date that has passed does not change it.
        if (status === OrderStatus.Paid) {
            return { status: OrderStatus.Paid };
        }

        if (status === OrderStatus.Overdue) {
            return {
                $or: [
                    { status: { $ne: OrderStatus.Paid }, dueDate: { $lt: now } },
                    // Stored overdue but no longer lapsed, which a later edit to
                    // the due date can produce. Displayed as overdue, so listed.
                    { status: OrderStatus.Overdue, dueDate: { $gte: now } }
                ]
            };
        }

        // pending and partially_paid, only while the due date still stands.
        return { status, dueDate: { $gte: now } };
    }

    async getOrdersByCreatedAtRange(userId: string, from: string, to: string): Promise<OrderWithPayments[]> {
        const start = new Date(from);
        start.setUTCHours(0, 0, 0, 0);

        const end = new Date(to);
        end.setUTCHours(23, 59, 59, 999);

        return OrderModel.aggregate<OrderWithPayments>([
            {
                $match: { user: this.toUserId(userId), createdAt: { $gte: start, $lte: end } }
            },
            { $sort: { createdAt: 1 } },
            {
                $lookup: {
                    from: PaymentModel.collection.name,
                    let: { orderId: { $toString: '$_id' } },
                    pipeline: [
                        { $match: { $expr: { $eq: ['$orderId', '$$orderId'] } } },
                        { $sort: { date: 1 } }
                    ],
                    as: 'payments'
                }
            }
        ]);
    }

    async deleteOrder(orderId: string, userId: string, session?: ClientSession): Promise<boolean> {
        const deletedOrder = await OrderModel.findOneAndDelete({ _id: orderId, user: userId }, { session });
        return deletedOrder ? true : false;
    }

    /**
     * `amountPaid` is supplied by the caller rather than read here: payments are
     * the payment service's to fetch, and having this service reach for them
     * would make the two circular.
     */
    async updateOrder(data: UpdateOrderPayload, orderId: string, userId: string, amountPaid = 0): Promise<Order | null> {
        const order = await OrderModel.findOne({ _id: orderId, user: userId });

        if (!order) {
            return null;
        }

        if (order.status === OrderStatus.Paid) {
            throw new ConflictError('Order already fully paid for');
        }

        const { total } = this.getTotals(data.lineItems as LineItem[]);

        if (total < amountPaid) {
            throw new ConflictError('Order total cannot be less than the payments already recorded', {
                errors: {
                    lineItems: `Order total ${formatNumber(total)} is less than the ${formatNumber(amountPaid)} already paid`
                }
            });
        }

        // Status, ownership and the totals are server-owned; only these three
        // fields are writable by the client.
        order.set({ customer: data.customer, dueDate: data.dueDate, lineItems: data.lineItems });

        await order.save();

        if (amountPaid > 0) {
            const restatedOrder = await this.updateOrderStatus(total - amountPaid, order);

            return restatedOrder ?? order;
        }

        return order;
    }

    getTotals (lineItems: LineItem[]): OrderTotals {
        const subTotal = lineItems.reduce((runningSubTotal: number, lineItem: LineItem): number => runningSubTotal + (lineItem.quantity * lineItem.unitPrice), 0);

        // There is no order-level tax or discount, so the total is the subtotal.
        return { subTotal, total: subTotal };
    };

    async updateOrderStatus(orderBalance: number, order: Order, session?: ClientSession): Promise<Order | null> {
        let orderStatus = order.status;
        const currentDateInMilliseconds = new Date().getTime();
        const orderDateInMilliseconds = new Date(order.dueDate).getTime();

        if (orderBalance === 0) {
            orderStatus = OrderStatus.Paid;
        } else if (orderBalance > 0 && currentDateInMilliseconds > orderDateInMilliseconds) {
            orderStatus = OrderStatus.Overdue;
        } else  {
            orderStatus = OrderStatus.PartiallyPaid;
        }

        return await OrderModel.findOneAndUpdate({ _id: order._id }, { $set: {  status: orderStatus } }, { returnDocument: 'after', runValidators: true, session }).lean();
    }
}

export const orderService: OrderService = new OrderService();
