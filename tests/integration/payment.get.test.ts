import request from 'supertest';
import { Application } from 'express';
import { Types } from 'mongoose';

import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import { seedOrder, seedPayment, seedUser } from '../helpers/seed';

const paymentsUrl = (orderId: string) => `/api/v1/payments/${orderId}`;

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

// Seeds an owner with an order, so the common case is one call.
const seedOwnedOrder = async () => {
    const user = await seedUser();
    const order = await seedOrder(user._id);

    return { user, order, cookie: authCookie(user) };
};

describe(`GET /api/v1/payments/:orderId`, () => {
    describe('for an order the user owns', () => {
        it('responds 200 with the payments recorded against it', async () => {
            const { order, cookie } = await seedOwnedOrder();
            await seedPayment(order._id.toString(), { amount: 40 });
            await seedPayment(order._id.toString(), { amount: 60 });

            const response = await request(app).get(paymentsUrl(order._id.toString())).set('Cookie', cookie);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveLength(2);
            expect(response.body.data.map((payment: { amount: number }) => payment.amount).sort()).toEqual([40, 60]);
        });

        it('reports how many there are', async () => {
            const { order, cookie } = await seedOwnedOrder();
            await seedPayment(order._id.toString());

            const response = await request(app).get(paymentsUrl(order._id.toString())).set('Cookie', cookie);

            expect(response.body.count).toBe(1);
        });

        it('responds 200 with an empty list when nothing has been paid yet', async () => {
            const { order, cookie } = await seedOwnedOrder();

            const response = await request(app).get(paymentsUrl(order._id.toString())).set('Cookie', cookie);

            expect(response.status).toBe(200);
            expect(response.body.data).toEqual([]);
            expect(response.body.count).toBe(0);
        });

        it('returns the amount, date and note of each payment', async () => {
            const { order, cookie } = await seedOwnedOrder();
            await seedPayment(order._id.toString(), { amount: 25, note: 'First instalment' });

            const response = await request(app).get(paymentsUrl(order._id.toString())).set('Cookie', cookie);

            expect(response.body.data[0]).toMatchObject({
                amount: 25,
                note: 'First instalment',
                status: 'paid',
                orderId: order._id.toString()
            });
            expect(response.body.data[0].date).toEqual(expect.any(String));
        });

        it('returns only the payments of the order asked for', async () => {
            const { user, order, cookie } = await seedOwnedOrder();
            const otherOrder = await seedOrder(user._id);
            await seedPayment(order._id.toString(), { amount: 40 });
            await seedPayment(otherOrder._id.toString(), { amount: 99 });

            const response = await request(app).get(paymentsUrl(order._id.toString())).set('Cookie', cookie);

            expect(response.body.data).toHaveLength(1);
            expect(response.body.data[0].amount).toBe(40);
        });
    });

    describe("for an order belonging to somebody else", () => {
        it('responds 404 rather than exposing the payments', async () => {
            const owner = await seedUser();
            const order = await seedOrder(owner._id);
            await seedPayment(order._id.toString(), { amount: 40 });

            const intruder = await seedUser({ email: 'intruder@example.com' });

            const response = await request(app)
                .get(paymentsUrl(order._id.toString()))
                .set('Cookie', authCookie(intruder));

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(false);
            expect(response.body.data).toBeUndefined();
        });
    });

    describe('for an order that does not exist', () => {
        it('responds 404', async () => {
            const { cookie } = await seedOwnedOrder();

            const response = await request(app)
                .get(paymentsUrl(new Types.ObjectId().toString()))
                .set('Cookie', cookie);

            expect(response.status).toBe(404);
        });
    });

    describe('with an order id that is not an id', () => {
        // No param validation in the controller: the ownership lookup casts the
        // id, and globalErrorHandler turns the resulting CastError into a 400.
        it('responds 400, not 500, and exposes nothing', async () => {
            const { cookie } = await seedOwnedOrder();

            const response = await request(app).get(paymentsUrl('not-an-id')).set('Cookie', cookie);

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.data).toBeUndefined();
        });
    });

    describe('without authentication', () => {
        it('responds 401', async () => {
            const { order } = await seedOwnedOrder();

            const response = await request(app).get(paymentsUrl(order._id.toString()));

            expect(response.status).toBe(401);
            expect(response.body).toMatchObject({
                success: false,
                errors: { msg: 'Authentication required' },
                errorCode: 'TOKEN_REQUIRED'
            });
        });
    });
});
