import request from 'supertest';
import { Application } from 'express';
import { Types } from 'mongoose';

import OrderModel from '@app/models/Order';
import PaymentModel from '@app/models/Payment';
import { OrderStatus, PaymentStatus } from '@app/types';
import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import { CreatePaymentOverrides, EXPECTED_SUB_TOTAL, validCreatePaymentPayload } from '../helpers/factories';
import { seedOrder, seedPayment, seedUser } from '../helpers/seed';

const PAYMENTS_URL = '/api/v1/payments';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

// The order is seeded first so the payload can point at a real order; tests that
// need a different body pass `payload` instead of `overrides`.
const makePayment = async ({
    overrides = {},
    payload,
    orderOverrides = {},
    orderStatus
}: {
    overrides?: CreatePaymentOverrides;
    payload?: unknown;
    orderOverrides?: Record<string, unknown>;
    orderStatus?: OrderStatus;
} = {}) => {
    const user = await seedUser();
    const order = await seedOrder(user._id, orderOverrides);

    // OrderSchema forces every new order to pending, so a status the test needs
    // has to be applied after the order exists.
    if (orderStatus) {
        await OrderModel.updateOne({ _id: order._id }, { $set: { status: orderStatus } });
    }

    const body = payload ?? validCreatePaymentPayload(order._id.toString(), overrides);

    const response = await request(app)
        .post(PAYMENTS_URL)
        .set('Cookie', authCookie(user))
        .send(body as object);

    return { user, order, response };
};

describe(`POST ${PAYMENTS_URL}`, () => {
    describe('with a valid payload', () => {
        it('responds 201 with the payment and the order', async () => {
            const { order, response } = await makePayment();

            expect(response.status).toBe(201);
            expect(response.body.success).toBe(true);
            expect(response.body.msg).toBe('Payment made successfully');
            expect(response.body.data.payment).toMatchObject({
                amount: 25,
                note: 'First instalment',
                orderId: order._id.toString(),
                status: PaymentStatus.Paid
            });
            expect(response.body.data.order._id).toBe(order._id.toString());
        });

        it('persists the payment', async () => {
            const { response } = await makePayment();

            const stored = await PaymentModel.findById(response.body.data.payment._id);

            expect(stored).not.toBeNull();
            expect(stored!.amount).toBe(25);
        });

        it('stamps the payment with a date', async () => {
            const { response } = await makePayment();

            expect(response.body.data.payment.date).toEqual(expect.any(String));
        });

        it('moves the order to partially paid while a balance remains', async () => {
            const { order, response } = await makePayment();

            expect(response.body.data.order.status).toBe(OrderStatus.PartiallyPaid);
            expect((await OrderModel.findById(order._id))!.status).toBe(OrderStatus.PartiallyPaid);
        });

        it('moves the order to paid when the payment settles it', async () => {
            const { response } = await makePayment({ overrides: { amount: EXPECTED_SUB_TOTAL } });

            expect(response.body.data.order.status).toBe(OrderStatus.Paid);
        });

        it('moves the order to overdue when a balance remains past the due date', async () => {
            const { response } = await makePayment({
                orderOverrides: { dueDate: '2020-01-01T00:00:00.000Z' }
            });

            expect(response.body.data.order.status).toBe(OrderStatus.Overdue);
        });

        it('accepts a payment with no note', async () => {
            const { response } = await makePayment({ overrides: { note: undefined } });

            expect(response.status).toBe(201);
            expect(response.body.data.payment.note).toBeUndefined();
        });
    });

    describe('fields the client is not allowed to set', () => {
        it('ignores a status supplied by the client', async () => {
            const { response } = await makePayment({
                overrides: { status: PaymentStatus.Refunded }
            });

            expect(response.body.data.payment.status).toBe(PaymentStatus.Paid);
        });

    });

    describe('the smallest amount that can be recorded', () => {
        it('accepts a payment of exactly 0.01', async () => {
            const { response } = await makePayment({ overrides: { amount: 0.01 } });

            expect(response.status).toBe(201);
        });

        it('responds 400 for a fraction of a penny', async () => {
            const { response } = await makePayment({ overrides: { amount: 0.001 } });

            expect(response.status).toBe(400);
            expect(response.body.errors.amount).toBe('Payment amount must be at least 0.01');
        });

        it('persists nothing when the amount is too small', async () => {
            await makePayment({ overrides: { amount: 0.001 } });

            expect(await PaymentModel.countDocuments()).toBe(0);
        });
    });

    describe('the date the payment was made', () => {
        it('records the date the client supplied', async () => {
            const { response } = await makePayment({
                overrides: { date: '2020-01-01T00:00:00.000Z' }
            });

            expect(response.status).toBe(201);
            expect(response.body.data.payment.date).toBe('2020-01-01T00:00:00.000Z');
        });

        it('accepts the yyyy-mm-dd a date input produces', async () => {
            const { response } = await makePayment({ overrides: { date: '2020-01-01' } });

            expect(response.status).toBe(201);
            expect(new Date(response.body.data.payment.date).toISOString()).toBe('2020-01-01T00:00:00.000Z');
        });

        it('falls back to now when the client omits it', async () => {
            const before = Date.now();
            const { response } = await makePayment({ overrides: { date: undefined } });
            const recorded = new Date(response.body.data.payment.date).getTime();

            expect(response.status).toBe(201);
            expect(recorded).toBeGreaterThanOrEqual(before);
            expect(recorded).toBeLessThanOrEqual(Date.now());
        });

        it('persists the supplied date, not just echoes it', async () => {
            const { response } = await makePayment({ overrides: { date: '2020-01-01T00:00:00.000Z' } });
            const stored = await PaymentModel.findById(response.body.data.payment._id).lean();

            expect(stored!.date.toISOString()).toBe('2020-01-01T00:00:00.000Z');
        });

        it('responds 400 when the date is not a date', async () => {
            const { response } = await makePayment({ overrides: { date: 'last thursday' } });

            expect(response.status).toBe(400);
            expect(response.body.errors).toMatchObject({ date: 'Invalid payment date' });
        });

        it('persists nothing when the date is rejected', async () => {
            await makePayment({ overrides: { date: 'last thursday' } });

            expect(await PaymentModel.countDocuments()).toBe(0);
        });

        it('responds 400 for a payment dated in the future', async () => {
            const tomorrow = new Date();
            tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

            const { response } = await makePayment({
                overrides: { date: tomorrow.toISOString().slice(0, 10) }
            });

            expect(response.status).toBe(400);
            expect(response.body.errors).toMatchObject({ date: 'Payment date cannot be in the future' });
            expect(await PaymentModel.countDocuments()).toBe(0);
        });

        it('accepts a payment dated today', async () => {
            const { response } = await makePayment({
                overrides: { date: new Date().toISOString().slice(0, 10) }
            });

            expect(response.status).toBe(201);
        });
    });

    describe('with an amount the order cannot take', () => {
        it('responds 409 when the amount is more than the order total', async () => {
            const { response } = await makePayment({ overrides: { amount: 200 } });

            expect(response.status).toBe(409);
            expect(response.body.success).toBe(false);
            expect(response.body.errors).toEqual({
                msg: 'Invalid payment amount',
                amount: 'Payment amount 200 cannot be more than 125 (order total)'
            });
        });

        it('responds 409 when the amount is more than the balance left', async () => {
            const user = await seedUser();
            const order = await seedOrder(user._id);
            await seedPayment(order._id.toString(), { amount: 100 });

            const response = await request(app)
                .post(PAYMENTS_URL)
                .set('Cookie', authCookie(user))
                .send(validCreatePaymentPayload(order._id.toString(), { amount: 50 }));

            expect(response.status).toBe(409);
            expect(response.body.errors.amount).toBe(
                'Payment amount 50 cannot be more than 25 (order balance)'
            );
        });

        it('persists nothing when the amount is rejected', async () => {
            await makePayment({ overrides: { amount: 200 } });

            expect(await PaymentModel.countDocuments()).toBe(0);
        });

        it('responds 409 for an order that is already fully paid', async () => {
            const { response } = await makePayment({ orderStatus: OrderStatus.Paid });

            expect(response.status).toBe(409);
            expect(response.body.errors.msg).toBe('Order already fully paid');
        });
    });

    describe('with an order the user cannot pay', () => {
        it('responds 404 for an order id that matches nothing', async () => {
            const { response } = await makePayment({
                payload: validCreatePaymentPayload(new Types.ObjectId().toString())
            });

            expect(response.status).toBe(404);
            expect(response.body.errors.msg).toBe('Order does not exist');
        });

        it('responds 404 for an order belonging to someone else', async () => {
            const owner = await seedUser();
            const order = await seedOrder(owner._id);
            const someoneElse = await seedUser({ email: 'someone.else@example.com' });

            const response = await request(app)
                .post(PAYMENTS_URL)
                .set('Cookie', authCookie(someoneElse))
                .send(validCreatePaymentPayload(order._id.toString()));

            expect(response.status).toBe(404);
            expect(await PaymentModel.countDocuments()).toBe(0);
        });

        it('responds 400, not 500, for an order id that is not an object id', async () => {
            const { response } = await makePayment({
                payload: validCreatePaymentPayload('not-an-object-id')
            });

            expect(response.status).toBe(400);
        });
    });

    describe('with an invalid payload', () => {
        it('responds 400 listing every offending field', async () => {
            const { response } = await makePayment({ payload: {} });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.errors.msg).toBe('Invalid payment data');
            expect(response.body.errors.orderId).toBe('Order ID is required');
            expect(response.body.errors.amount).toBe('Payment amount is required');
        });

        it.each([
            ['a zero amount', { amount: 0 }],
            ['a negative amount', { amount: -25 }],
            ['a non-numeric amount', { amount: 'twenty-five' }],
            ['a missing order id', { orderId: undefined }]
        ])('responds 400, not 500, for %s', async (_label, overrides) => {
            const { response } = await makePayment({ overrides });

            expect(response.status).toBe(400);
        });

        it('persists nothing when the payload is rejected', async () => {
            await makePayment({ payload: {} });

            expect(await PaymentModel.countDocuments()).toBe(0);
        });

        it('leaves the order untouched when the payload is rejected', async () => {
            const { order } = await makePayment({ overrides: { amount: 0 } });

            expect((await OrderModel.findById(order._id))!.status).toBe(OrderStatus.Pending);
        });
    });

    describe('without authentication', () => {
        it('responds 401', async () => {
            const user = await seedUser();
            const order = await seedOrder(user._id);

            const response = await request(app)
                .post(PAYMENTS_URL)
                .send(validCreatePaymentPayload(order._id.toString()));

            expect(response.status).toBe(401);
            expect(response.body).toMatchObject({
                success: false,
                errors: { msg: 'Authentication required' },
                errorCode: 'TOKEN_REQUIRED'
            });
        });

        it('persists nothing', async () => {
            const user = await seedUser();
            const order = await seedOrder(user._id);

            await request(app).post(PAYMENTS_URL).send(validCreatePaymentPayload(order._id.toString()));

            expect(await PaymentModel.countDocuments()).toBe(0);
        });

        it('rejects before validating the payload', async () => {
            const response = await request(app).post(PAYMENTS_URL).send({});

            expect(response.status).toBe(401);
        });
    });
});
