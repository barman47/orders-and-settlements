import request from 'supertest';
import { Application } from 'express';

import { OrderStatus } from '@app/types';
import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import { EXPECTED_SUB_TOTAL } from '../helpers/factories';
import { seedOrder, seedPayment, seedUser } from '../helpers/seed';

const ORDERS_URL = '/api/v1/orders';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

const get = (cookie?: string) => {
    const req = request(app).get(ORDERS_URL);

    return cookie ? req.set('Cookie', cookie) : req;
};

describe(`GET ${ORDERS_URL}`, () => {
    describe('the payments it carries', () => {
        it('attaches each order its own payments', async () => {
            const user = await seedUser();
            const order = await seedOrder(user._id, { customer: 'Acme Ltd' });
            const other = await seedOrder(user._id, { customer: 'Globex Inc' });

            await seedPayment(order._id.toString(), { amount: 10 });
            await seedPayment(order._id.toString(), { amount: 15 });
            await seedPayment(other._id.toString(), { amount: 99 });

            const response = await get(authCookie(user));

            const byCustomer = Object.fromEntries(
                response.body.data.map((entry: { customer: string; payments: { amount: number }[] }) => [
                    entry.customer,
                    entry.payments.map((payment) => payment.amount).sort((a, b) => a - b)
                ])
            );
            expect(byCustomer['Acme Ltd']).toEqual([10, 15]);
            expect(byCustomer['Globex Inc']).toEqual([99]);
        });

        it('gives an unpaid order an empty list rather than leaving the field out', async () => {
            const user = await seedUser();
            await seedOrder(user._id);

            const response = await get(authCookie(user));

            // The dashboard reads this to work out paid and due, so the field
            // has to be there whether or not anything has been paid.
            expect(response.body.data[0].payments).toEqual([]);
        });

        it('returns them oldest first', async () => {
            const user = await seedUser();
            const order = await seedOrder(user._id);

            await seedPayment(order._id.toString(), { amount: 30, date: '2026-06-20T00:00:00.000Z' });
            await seedPayment(order._id.toString(), { amount: 10, date: '2026-06-05T00:00:00.000Z' });

            const response = await get(authCookie(user));

            expect(response.body.data[0].payments.map((payment: { amount: number }) => payment.amount)).toEqual([
                10, 30
            ]);
        });

        it('never carries payments belonging to somebody else\'s order', async () => {
            const owner = await seedUser();
            const theirOrder = await seedOrder(owner._id);
            await seedPayment(theirOrder._id.toString(), { amount: 99 });

            const stranger = await seedUser({ email: 'stranger@example.com' });
            await seedOrder(stranger._id, { customer: 'Mine Co' });

            const response = await get(authCookie(stranger));

            expect(response.body.data).toHaveLength(1);
            expect(response.body.data[0].payments).toEqual([]);
        });
    });

    describe('for a user with orders', () => {
        it('responds 200 with every order they own', async () => {
            const user = await seedUser();
            await seedOrder(user._id, { customer: 'First Corp' });
            await seedOrder(user._id, { customer: 'Second Corp' });

            const response = await get(authCookie(user));

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveLength(2);
            expect(response.body.data.map((order: { customer: string }) => order.customer).sort())
                .toEqual(['First Corp', 'Second Corp']);
        });

        it('reports the number of orders returned', async () => {
            const user = await seedUser();
            await seedOrder(user._id);
            await seedOrder(user._id, { customer: 'Second Corp' });
            await seedOrder(user._id, { customer: 'Third Corp' });

            const response = await get(authCookie(user));

            expect(response.body.count).toBe(3);
            expect(response.body.count).toBe(response.body.data.length);
        });

        it('returns the stored orders in full', async () => {
            const user = await seedUser();
            await seedOrder(user._id);

            const response = await get(authCookie(user));

            expect(response.body.data[0]).toMatchObject({
                customer: 'Acme Corp',
                dueDate: '2026-09-01T00:00:00.000Z',
                status: OrderStatus.Pending,
                subTotal: EXPECTED_SUB_TOTAL,
                total: EXPECTED_SUB_TOTAL,
                user: user._id.toString()
            });
            expect(response.body.data[0].lineItems).toHaveLength(2);
        });
    });

    describe('when other users have orders too', () => {
        it('returns only the caller\'s orders', async () => {
            const user = await seedUser();
            const other = await seedUser({ email: 'someone.else@example.com' });
            await seedOrder(user._id, { customer: 'Mine' });
            await seedOrder(other._id, { customer: 'Theirs' });

            const response = await get(authCookie(user));

            expect(response.body.data).toHaveLength(1);
            expect(response.body.data[0].customer).toBe('Mine');
        });

        it('responds 200 with an empty list for a user with none of their own', async () => {
            const owner = await seedUser();
            await seedOrder(owner._id);
            const stranger = await seedUser({ email: 'someone.else@example.com' });

            const response = await get(authCookie(stranger));

            expect(response.status).toBe(200);
            expect(response.body.data).toEqual([]);
            expect(response.body.count).toBe(0);
        });
    });

    describe('without authentication', () => {
        it('responds 401', async () => {
            const user = await seedUser();
            await seedOrder(user._id);

            const response = await get();

            expect(response.status).toBe(401);
            expect(response.body.errorCode).toBe('TOKEN_REQUIRED');
        });

        it('does not reach the handler', async () => {
            const user = await seedUser();
            await seedOrder(user._id);

            const response = await get();

            expect(response.body).not.toHaveProperty('data');
            expect(response.body).not.toHaveProperty('count');
        });
    });
});
