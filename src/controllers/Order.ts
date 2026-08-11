import { Request, Response } from 'express';

import { CreateOrderPayload } from '@app/types';
import { ValidationError } from '@app/utils/AppError';
import { sendServerResponse } from '@app/utils/sendServerResponse';
import { validateCreateOrder } from '@app/utils/validation/order/create';
import { orderService } from '@app/services/api/order.service';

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

    public async getOrder(_req: Request, _res: Response): Promise<void> {
    }

    public async getOrders(_req: Request, _res: Response): Promise<void> {
    }

    public async updateOrder(_req: Request, _res: Response): Promise<void> {
    }

    public async deleteOrder(_req: Request, _res: Response): Promise<void> {
    }
}
