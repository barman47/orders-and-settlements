import { Request, Response } from 'express';

import { CreatePaymentPayload, OrderStatus, PaymentOrderIdParams } from '@app/types';
import { ConflictError, NotFoundError, ValidationError } from '@app/utils/AppError';
import { sendServerResponse } from '@app/utils/sendServerResponse';
import { validateCreatePayment } from '@app/utils/validation/payment/create';
import { orderService } from '@app/services/api/order.service';
import { paymentService } from '@app/services/api/payment.service';

export class Payment {
    public async create(req: Request, res: Response) {
        const data = req.body as CreatePaymentPayload;

        const { errors, isValid } = validateCreatePayment(data);

        if (!isValid) {
            throw new ValidationError('Invalid payment data', { errors: { ...errors } });
        }

        const order = await orderService.getOrder(data.orderId, req.user!._id.toString());

        if (!order) {
            throw new NotFoundError('Order does not exist');
        }

        if (order.status === OrderStatus.Paid) {
            throw new ConflictError('Order already fully paid');
        }

        const { payment: newPayment, order: updatedOrder } = await paymentService.makePayment(data, order);

        sendServerResponse(res, {
            statusCode: 201,
            success: true,
            data: { payment: newPayment, order: updatedOrder },
            msg: 'Payment made successfully'
        });
    }

    public async get(req: Request<PaymentOrderIdParams>, res: Response) {
        const order = await orderService.getOrder(req.params.orderId, req.user!._id.toString());

        if (!order) {
            throw new NotFoundError('Order does not exist');
        }

        const payments = await paymentService.getPayments(req.params.orderId);
        sendServerResponse(res, {
            statusCode: 200,
            success: true,
            data: payments,
            count: payments.length
        });
    }
}
