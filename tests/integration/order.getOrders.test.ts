import request from 'supertest';
import { Application } from 'express';

import { OrderStatus } from '@app/types';
import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import { EXPECTED_SUB_TOTAL } from '../helpers/factories';
import { seedOrder, seedUser } from '../helpers/seed';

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
