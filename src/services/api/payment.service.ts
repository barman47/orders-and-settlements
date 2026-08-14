import mongoose, { ClientSession } from 'mongoose';
import PaymentModel from '@app/models/Payment';
import { CreatePaymentPayload, Order, Payment, PaymentDocument } from '@app/types';
import { ConflictError } from '@app/utils/AppError';
import formatNumber from '@app/utils/formatNumber';
import { orderService } from './order.service';

class PaymentService {
    async create(payment: CreatePaymentPayload, session?: ClientSession): Promise<PaymentDocument> {
        const { amount, note, orderId, date } = payment;
        // `date` is spread in only when supplied: passing the key with an
        // undefined value would still let the schema default apply, but saying
        // so explicitly keeps the fallback obvious.
        const [newPayment] = await PaymentModel.create(
            [{ amount, note, orderId, ...(date ? { date } : {}) }],
            { session }
        );
        return newPayment;
    }

    async makePayment(payment: CreatePaymentPayload, order: Order): Promise<{ payment: PaymentDocument; order: Order }> {
        if (payment.amount > order.total) {
            throw new ConflictError('Invalid payment amount', {
                errors: {
                    amount: `Payment amount ${formatNumber(payment.amount)} cannot be more than ${formatNumber(order.total)} (order total)`
                }
            });
        }

        const session = await mongoose.startSession();

        try {
            return await session.withTransaction(async () => {
                const payments = await this.getPayments(order._id.toString(), session);
                const orderBalance = this.getOrderBalance(order.total, payments);

                if (payment.amount > orderBalance) {
                    throw new ConflictError('Invalid payment amount', {
                        errors: {
                            amount: `Payment amount ${formatNumber(payment.amount)} cannot be more than ${formatNumber(orderBalance)} (order balance)`
                        }
                    });
                }

                const newPayment = await this.create(payment, session);
                const updatedOrder = await orderService.updateOrderStatus(orderBalance - payment.amount, order, session);

                return { payment: newPayment, order: updatedOrder! };
            });
        } finally {
            await session.endSession();
        }
    }

    getTotalPayments(payments: Payment[]): number {
        return payments.reduce((accumulatedTotal, payment) => {
            return accumulatedTotal + payment.amount;
        }, 0);
    }

    getOrderBalance(orderTotal: number, payments: Payment[]): number {
        const totalPayment = this.getTotalPayments(payments);
        return orderTotal - totalPayment;
    }

    /**
     * A payment has no meaning without the order it pays for, so the two are
     * removed together. Takes a session because the caller runs both in one
     * transaction — half a deletion would leave payments pointing at nothing.
     */
    async deletePaymentsByOrder(orderId: string, session?: ClientSession): Promise<number> {
        const { deletedCount } = await PaymentModel.deleteMany({ orderId }, { session });

        return deletedCount ?? 0;
    }

    async getPayments(orderId: string, session?: ClientSession): Promise<Payment[]> {
        return PaymentModel.find({ orderId }).session(session ?? null).lean();
    }
}

export const paymentService: PaymentService = new PaymentService();
