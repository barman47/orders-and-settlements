import OrderModel from '@app/models/Order';
import { CreateOrderPayload, LineItem, Order, OrderDocument, OrderStatus, OrderTotals, UpdateOrderPayload } from '@app/types';
import { ConflictError } from '@app/utils/AppError';

class OrderService {
    async createOrder (order: CreateOrderPayload): Promise<OrderDocument> {
        return OrderModel.create(order);
    }

    async getOrder(orderId: string): Promise<Order | null> {
        return await OrderModel.findOne({ _id:  orderId }).lean();
    }

    async getOrders(userId: string): Promise<Order[]> {
        return OrderModel.find({ user: userId }).lean();
    }

    async deleteOrder(orderId: string, userId: string): Promise<boolean> {
        const deletedOrder = await OrderModel.findOneAndDelete({ _id: orderId, user: userId });
        return deletedOrder ? true : false;
    }

    async updateOrder(data: UpdateOrderPayload, orderId: string, userId: string): Promise<Order | null> {
        const order = await OrderModel.findOne({ _id: orderId, user: userId });

        if (!order) {
            return null;
        }

        if (order.status === OrderStatus.Paid) {
            throw new ConflictError('Order already fully paid for');
        }

        // Status, ownership and the totals are server-owned; only these three
        // fields are writable by the client.
        order.set({ customer: data.customer, dueDate: data.dueDate, lineItems: data.lineItems });

        await order.save();

        return order;
    }

    getTotals (lineItems: LineItem[]): OrderTotals {
        const subTotal = lineItems.reduce((runningSubTotal: number, lineItem: LineItem): number => runningSubTotal + (lineItem.quantity * lineItem.unitPrice), 0);

        // There is no order-level tax or discount, so the total is the subtotal.
        return { subTotal, total: subTotal };
    };
}

export const orderService: OrderService = new OrderService();
