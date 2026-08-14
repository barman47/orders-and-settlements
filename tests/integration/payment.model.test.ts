import { Types } from 'mongoose';

import PaymentModel from '@app/models/Payment';
import { PaymentStatus } from '@app/types';
import { CreatePaymentOverrides, validCreatePaymentPayload } from '../helpers/factories';

const ORDER_ID = new Types.ObjectId().toString();

const aPayment = (overrides: CreatePaymentOverrides = {}) =>
    new PaymentModel(validCreatePaymentPayload(ORDER_ID, overrides));

describe('PaymentSchema', () => {
    describe('required fields', () => {
        it.each([['amount'], ['orderId']])('rejects a payment with no %s', async (field) => {
            await expect(aPayment({ [field]: undefined }).save()).rejects.toThrow(/required/i);
        });

        it('accepts a payment with no note', async () => {
            const payment = await aPayment({ note: undefined }).save();

            expect(payment.note).toBeUndefined();
        });
    });

    describe('amount', () => {
        it.each([
            ['zero', 0],
            ['a negative amount', -25]
        ])('rejects %s', async (_label, amount) => {
            await expect(aPayment({ amount }).save()).rejects.toThrow(
                /Payment amount must be at least 0.01/
            );
        });

        it('stores a fractional amount', async () => {
            const payment = await aPayment({ amount: 19.99 }).save();

            expect(payment.amount).toBe(19.99);
        });
    });

    describe('date', () => {
        it('stamps the payment when none is supplied', async () => {
            const before = Date.now();
            const payment = await aPayment().save();

            expect(payment.date).toBeInstanceOf(Date);
            expect(payment.date.getTime()).toBeGreaterThanOrEqual(before);
            expect(payment.date.getTime()).toBeLessThanOrEqual(Date.now());
        });
    });

    describe('status', () => {
        it('defaults to paid', async () => {
            const payment = await aPayment().save();

            expect(payment.status).toBe(PaymentStatus.Paid);
        });

        it('accepts refunded', async () => {
            const payment = await aPayment({ status: PaymentStatus.Refunded }).save();

            expect(payment.status).toBe(PaymentStatus.Refunded);
        });

        it('rejects an unsupported status', async () => {
            await expect(aPayment({ status: 'settled' }).save()).rejects.toThrow(/settled/);
        });
    });

    it('trims the order id', async () => {
        const payment = await aPayment({ orderId: `  ${ORDER_ID}  ` }).save();

        expect(payment.orderId).toBe(ORDER_ID);
    });

    it('trims the note', async () => {
        const payment = await aPayment({ note: '  First instalment  ' }).save();

        expect(payment.note).toBe('First instalment');
    });
});
