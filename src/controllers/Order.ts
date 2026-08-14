import { Request, Response } from 'express';
import mongoose from 'mongoose';

import {
    CreateOrderPayload,
    ExportOrdersQuery,
    OrderIdParams,
    OrderStatus,
    UpdateOrderPayload
} from '@app/types';
import { NotFoundError, ValidationError } from '@app/utils/AppError';
import { sendServerResponse } from '@app/utils/sendServerResponse';
import {
    validateCreateOrder,
    validateExportOrdersQuery,
    validateGetOrdersQuery,
    validateOrderIdParam,
    validateUpdateOrder
} from '@app/utils/validation/order';
import { orderService } from '@app/services/api/order.service';
import { paymentService } from '@app/services/api/payment.service';

export class Order {
    public async create(req: Request, res: Response): Promise<void> {
        const data = req.body as CreateOrderPayload;

        const { errors, isValid } = validateCreateOrder(data);

        if (!isValid) {
            throw new ValidationError('Invalid order data', { errors: { ...errors } });
        }

        const newOrder = await orderService.createOrder({ ...data, user: req.user!._id });

        sendServerResponse(res, {
            statusCode: 201,
            success: true,
            data: newOrder,
            msg: 'Order created successfully'
        });
    }

    public async exportOrders(req: Request, res: Response): Promise<void> {
        const { errors, isValid } = validateExportOrdersQuery(req.query as Record<string, unknown>);

        if (!isValid) {
            throw new ValidationError('Invalid export range', { errors: { ...errors } });
        }

        const { from, to } = req.query as ExportOrdersQuery;

        const data = await orderService.getOrdersByCreatedAtRange(req.user!._id.toString(), from!, to!);

        sendServerResponse(res, {
            statusCode: 200,
            success: true,
            data,
            count: data.length
        });
    }

    public async getOrder(req: Request<OrderIdParams>, res: Response): Promise<void> {
        const { isValid } = validateOrderIdParam(req.params.id);

        if (!isValid) {
            throw new ValidationError('Invalid order id');
        }

        const order = await orderService.getOrder(req.params.id, req.user!._id.toString());

        if (!order) {
            throw new NotFoundError('Order does not exist');
        }

        sendServerResponse(res, {
            statusCode: 200,
            success: true,
            data: order
        });
    }

    public async getOrders(req: Request, res: Response): Promise<void> {
        const { errors, isValid } = validateGetOrdersQuery(req.query as Record<string, unknown>);

        if (!isValid) {
            throw new ValidationError('Invalid order filters', { errors: { ...errors } });
        }

        const { orders, total, page, limit } = await orderService.getOrders(req.user!._id.toString(), {
            status: (req.query.status as OrderStatus) || undefined,
            page: req.query.page ? Number(req.query.page) : undefined,
            limit: req.query.limit ? Number(req.query.limit) : undefined
        });

        const totalPages = Math.ceil(total / limit);

        sendServerResponse(res, {
            statusCode: 200,
            success: true,
            data: orders,
            count: orders.length,
            pagination: {
                total,
                totalPages,
                currentPage: page,
                ...(page < totalPages ? { next: { page: page + 1, limit } } : {}),
                ...(page > 1 ? { previous: { page: page - 1, limit } } : {})
            }
        });
    }

    public async updateOrder(req: Request<OrderIdParams>, res: Response): Promise<void> {
        const { isValid: isOrderIdValid } = validateOrderIdParam(req.params.id);

        if (!isOrderIdValid) {
            throw new ValidationError('Invalid order id');
        }

        const data = req.body as UpdateOrderPayload;

        const { errors, isValid } = validateUpdateOrder(data);

        if (!isValid) {
            throw new ValidationError('Invalid order data', { errors: { ...errors } });
        }

        const payments = await paymentService.getPayments(req.params.id);
        const amountPaid = paymentService.getTotalPayments(payments);

        const updatedOrder = await orderService.updateOrder(
            data,
            req.params.id,
            req.user!._id.toString(),
            amountPaid
        );

        if (!updatedOrder) {
            throw new NotFoundError(`No order found with id ${req.params.id}`);
        }

        sendServerResponse(res, {
            statusCode: 200,
            success: true,
            data: updatedOrder,
            msg: 'Order updated successfully'
        });
    }

    public async deleteOrder(req: Request<OrderIdParams>, res: Response): Promise<void> {
        const { isValid } = validateOrderIdParam(req.params.id);

        if (!isValid) {
            throw new ValidationError('Invalid order id');
        }

        const session = await mongoose.startSession();
        let deleted: boolean;

        try {
            deleted = await session.withTransaction(async () => {
                const removed = await orderService.deleteOrder(req.params.id, req.user!._id.toString(), session);

                // Not theirs, or not there: nothing to cascade to.
                if (!removed) {
                    return false;
                }

                await paymentService.deletePaymentsByOrder(req.params.id, session);

                return true;
            });
        } finally {
            await session.endSession();
        }

        if (!deleted) {
            throw new NotFoundError(`No order found with id ${req.params.id}`);
        }

        sendServerResponse(res, {
            statusCode: 200,
            success: true,
            msg: 'Order deleted successfully'
        });
    }
}
