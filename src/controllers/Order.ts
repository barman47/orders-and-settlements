import { Request, Response } from 'express';

import { CreateOrderPayload, OrderIdParams } from '@app/types';
import { ForbiddenError, NotFoundError, ValidationError } from '@app/utils/AppError';
import { sendServerResponse } from '@app/utils/sendServerResponse';
import { validateCreateOrder } from '@app/utils/validation/order/create';
import { orderService } from '@app/services/api/order.service';
import isOwner from '@app/utils/isOwner';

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

    public async getOrder(req: Request<OrderIdParams>, res: Response): Promise<void> {
        const order = await orderService.getOrder(req.params.id);

        if (!order) {
            throw new NotFoundError('Order does not exist');
        }

        if (!isOwner(req.user!._id.toString(), order.user.toString())) {
            throw new ForbiddenError ('Not authorized to access this order');
        }

        sendServerResponse(res, {
            statusCode: 200,
            success: true,
            data: order
        });
    }

    public async getOrders(req: Request, res: Response): Promise<void> {
        const orders = await orderService.getOrders(req.user!._id.toString());

        sendServerResponse(res, {
            statusCode: 200,
            success: true,
            data: orders,
            count: orders.length
        });
    }

    public async updateOrder(_req: Request, _res: Response): Promise<void> {
    }

    public async deleteOrder(_req: Request, _res: Response): Promise<void> {
    }
}
