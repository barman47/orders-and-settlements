import { Types } from 'mongoose';

import OrderModel from '@app/models/Order';
import PaymentModel from '@app/models/Payment';
import { paymentService } from '@app/services/api/payment.service';
import { Order, OrderStatus, PaymentStatus } from '@app/types';
import { ConflictError } from '@app/utils/AppError';
import { EXPECTED_SUB_TOTAL, validCreatePaymentPayload } from '../helpers/factories';
import { seedOrder, seedPayment, seedUser } from '../helpers/seed';

// makePayment takes a plain order, the way orderService.getOrder returns one.
const anOrder = async (overrides: Record<string, unknown> = {}): Promise<Order> => {
    const user = await seedUser();
    return anOrderFor(user._id, overrides);
};

const anOrderFor = async (user: Types.ObjectId, overrides: Record<string, unknown> = {}): Promise<Order> =>
    (await seedOrder(user, overrides)).toObject();

const pay = (order: Order, amount: number) =>
    paymentService.makePayment(validCreatePaymentPayload(order._id.toString(), { amount }), order);

describe('paymentService.makePayment', () => {
    describe('a payment within the balance', () => {
        it('records the payment against the order', async () => {
            const order = await anOrder();

            const { payment } = await pay(order, 25);

            expect(payment.amount).toBe(25);
            expect(payment.orderId).toBe(order._id.toString());
            expect(payment.status).toBe(PaymentStatus.Paid);
        });

        it('persists the payment', async () => {
            const order = await anOrder();

            const { payment } = await pay(order, 25);

            expect(await PaymentModel.findById(payment._id)).not.toBeNull();
        });

        it('keeps the note from the payload', async () => {
            const order = await anOrder();

            const { payment } = await pay(order, 25);

            expect(payment.note).toBe('First instalment');
        });

        it('returns the order as it now stands', async () => {
            const order = await anOrder();

            const { order: updated } = await pay(order, 25);

            expect(updated._id.toString()).toBe(order._id.toString());
            expect(updated.status).toBe(OrderStatus.PartiallyPaid);
        });
    });

    describe('the order status it leaves behind', () => {
        it('marks the order partially paid while a balance remains', async () => {
            const order = await anOrder();

            await pay(order, 25);

            expect((await OrderModel.findById(order._id))!.status).toBe(OrderStatus.PartiallyPaid);
        });

        it('marks the order paid when the payment settles it in one go', async () => {
            const order = await anOrder();

            await pay(order, EXPECTED_SUB_TOTAL);

            expect((await OrderModel.findById(order._id))!.status).toBe(OrderStatus.Paid);
        });

        it('marks the order paid when instalments settle it between them', async () => {
            const order = await anOrder();

            await pay(order, 100);
            await pay(order, 25);

            expect((await OrderModel.findById(order._id))!.status).toBe(OrderStatus.Paid);
        });

        it('marks the order overdue when a balance remains past the due date', async () => {
            const order = await anOrder({ dueDate: '2020-01-01T00:00:00.000Z' });

            await pay(order, 25);

            expect((await OrderModel.findById(order._id))!.status).toBe(OrderStatus.Overdue);
        });

        it('marks a settled order paid even when it is past its due date', async () => {
            const order = await anOrder({ dueDate: '2020-01-01T00:00:00.000Z' });

            await pay(order, EXPECTED_SUB_TOTAL);

            expect((await OrderModel.findById(order._id))!.status).toBe(OrderStatus.Paid);
        });
    });

    describe('a payment larger than the order total', () => {
        it('rejects with a conflict naming the order total', async () => {
            const order = await anOrder();

            await expect(pay(order, 200)).rejects.toMatchObject({
                statusCode: 409,
                msg: 'Invalid payment amount',
                errors: { amount: 'Payment amount 200 cannot be more than 125 (order total)' }
            });
        });

        it('rejects with a ConflictError', async () => {
            const order = await anOrder();

            await expect(pay(order, 200)).rejects.toBeInstanceOf(ConflictError);
        });

        it('records no payment', async () => {
            const order = await anOrder();

            await expect(pay(order, 200)).rejects.toThrow();

            expect(await PaymentModel.countDocuments()).toBe(0);
        });

        it('leaves the order status alone', async () => {
            const order = await anOrder();

            await expect(pay(order, 200)).rejects.toThrow();

            expect((await OrderModel.findById(order._id))!.status).toBe(OrderStatus.Pending);
        });
    });

    describe('a payment larger than the remaining balance', () => {
        it('rejects with a conflict naming the balance, not the total', async () => {
            const order = await anOrder();
            await pay(order, 100);

            await expect(pay(order, 50)).rejects.toMatchObject({
                statusCode: 409,
                errors: { amount: 'Payment amount 50 cannot be more than 25 (order balance)' }
            });
        });

        it('records no second payment', async () => {
            const order = await anOrder();
            await pay(order, 100);

            await expect(pay(order, 50)).rejects.toThrow();

            expect(await PaymentModel.countDocuments()).toBe(1);
        });

        it('leaves the status the first payment set', async () => {
            const order = await anOrder();
            await pay(order, 100);

            await expect(pay(order, 50)).rejects.toThrow();

            expect((await OrderModel.findById(order._id))!.status).toBe(OrderStatus.PartiallyPaid);
        });

        it('rejects any payment once the balance is zero', async () => {
            const order = await anOrder();
            await pay(order, EXPECTED_SUB_TOTAL);

            await expect(pay(order, 1)).rejects.toMatchObject({
                errors: { amount: 'Payment amount 1 cannot be more than 0 (order balance)' }
            });
        });

        // The balance is read inside the transaction, so payments already on the
        // order count even though the caller's copy predates them.
        it('counts payments the caller did not know about', async () => {
            const order = await anOrder();
            await seedPayment(order._id.toString(), { amount: 120 });

            await expect(pay(order, 25)).rejects.toMatchObject({
                errors: { amount: 'Payment amount 25 cannot be more than 5 (order balance)' }
            });
        });
    });

    it('accepts a fractional payment', async () => {
        const order = await anOrder();

        const { payment } = await pay(order, 19.99);

        expect(payment.amount).toBe(19.99);
    });
});

describe('paymentService.getPayments', () => {
    it('returns every payment made against the order', async () => {
        const order = await anOrder();
        await seedPayment(order._id.toString(), { amount: 25 });
        await seedPayment(order._id.toString(), { amount: 50 });

        const found = await paymentService.getPayments(order._id.toString());

        expect(found).toHaveLength(2);
        expect(found.map((payment) => payment.amount).sort((a, b) => a - b)).toEqual([25, 50]);
    });

    it('leaves out payments made against another order', async () => {
        const user = await seedUser();
        const order = await anOrderFor(user._id);
        const other = await anOrderFor(user._id);
        await seedPayment(order._id.toString(), { amount: 25 });
        await seedPayment(other._id.toString(), { amount: 50 });

        const found = await paymentService.getPayments(order._id.toString());

        expect(found).toHaveLength(1);
        expect(found[0].amount).toBe(25);
    });

    it('returns plain objects, not mongoose documents', async () => {
        const order = await anOrder();
        await seedPayment(order._id.toString());

        const [found] = await paymentService.getPayments(order._id.toString());

        expect(found).not.toHaveProperty('save');
    });

    it('returns an empty array when the order has no payments', async () => {
        const order = await anOrder();

        await expect(paymentService.getPayments(order._id.toString())).resolves.toEqual([]);
    });

    // orderId is a plain string on the schema, so an id matching nothing is a
    // miss rather than a CastError.
    it('returns an empty array for an order id that matches nothing', async () => {
        await expect(paymentService.getPayments(new Types.ObjectId().toString())).resolves.toEqual([]);
    });
});

describe('paymentService.create', () => {
    it('returns the created payment', async () => {
        const order = await anOrder();

        const payment = await paymentService.create(validCreatePaymentPayload(order._id.toString()));

        expect(payment._id).toBeDefined();
        expect(payment.amount).toBe(25);
    });

    // create is the raw insert makePayment builds on: it applies the schema but
    // knows nothing about the order's balance.
    it('does not check the amount against the order', async () => {
        const order = await anOrder();

        const payment = await paymentService.create(
            validCreatePaymentPayload(order._id.toString(), { amount: 10_000 })
        );

        expect(payment.amount).toBe(10_000);
    });

    it('rejects an amount the schema will not take', async () => {
        const order = await anOrder();

        await expect(
            paymentService.create(validCreatePaymentPayload(order._id.toString(), { amount: 0 }))
        ).rejects.toThrow(/Payment amount must be at least 0.01/);
    });
});
