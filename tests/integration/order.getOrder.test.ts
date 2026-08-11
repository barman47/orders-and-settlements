import request from 'supertest';
import { Application } from 'express';
import { Types } from 'mongoose';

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

const seedOrderForOwner = async () => {
    const owner = await seedUser();
    const order = await seedOrder(owner._id);

    return { owner, order };
};

const get = (id: string, cookie?: string) => {
    const req = request(app).get(`${ORDERS_URL}/${id}`);

    return cookie ? req.set('Cookie', cookie) : req;
};

describe(`GET ${ORDERS_URL}/:id`, () => {
    describe('as the order owner', () => {
        it('responds 200 with the order', async () => {
            const { owner, order } = await seedOrderForOwner();

            const response = await get(order._id.toString(), authCookie(owner));

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data._id).toBe(order._id.toString());
        });

        it('returns the stored order in full', async () => {
            const { owner, order } = await seedOrderForOwner();

            const response = await get(order._id.toString(), authCookie(owner));

            expect(response.body.data).toMatchObject({
                customer: 'Acme Corp',
                dueDate: '2026-09-01T00:00:00.000Z',
                status: OrderStatus.Pending,
                subTotal: EXPECTED_SUB_TOTAL,
                total: EXPECTED_SUB_TOTAL,
                user: owner._id.toString()
            });
            expect(response.body.data.lineItems).toHaveLength(2);
        });

        it('returns the order named in the path, not just any of theirs', async () => {
            const owner = await seedUser();
            await seedOrder(owner._id, { customer: 'First Corp' });
            const second = await seedOrder(owner._id, { customer: 'Second Corp' });

            const response = await get(second._id.toString(), authCookie(owner));

            expect(response.body.data.customer).toBe('Second Corp');
        });
    });

    describe('as a user who does not own the order', () => {
        const asStranger = async () => {
            const { order } = await seedOrderForOwner();
            const stranger = await seedUser({ email: 'someone.else@example.com' });

            return get(order._id.toString(), authCookie(stranger));
        };

        // orderService.getOrder scopes the query to the authenticated user, so
        // someone else's order is indistinguishable from one that never existed
        // — the controller's ForbiddenError branch is no longer reachable.
        it('responds 404 rather than admitting the order exists', async () => {
            const response = await asStranger();

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(false);
            expect(response.body.errors.msg).toBe('Order does not exist');
        });

        it('does not leak the order in the body', async () => {
            const response = await asStranger();

            expect(response.body).not.toHaveProperty('data');
        });
    });

    describe('when no such order exists', () => {
        it('responds 404', async () => {
            const user = await seedUser();

            const response = await get(new Types.ObjectId().toString(), authCookie(user));

            expect(response.status).toBe(404);
            expect(response.body.errors.msg).toBe('Order does not exist');
        });

    });

    describe('for an id that is not an ObjectId', () => {
        it('responds 400, not 500', async () => {
            const user = await seedUser();

            const response = await get('not-an-object-id', authCookie(user));

            expect(response.status).toBe(400);
        });

        it('does not report it as a missing order', async () => {
            const user = await seedUser();

            const response = await get('not-an-object-id', authCookie(user));

            expect(response.body.errors.msg).toBe('Invalid order id');
        });
    });

    describe('without authentication', () => {
        it('responds 401', async () => {
            const { order } = await seedOrderForOwner();

            const response = await get(order._id.toString());

            expect(response.status).toBe(401);
            expect(response.body.errorCode).toBe('TOKEN_REQUIRED');
        });

        it('does not reach the handler', async () => {
            const { order } = await seedOrderForOwner();

            const response = await get(order._id.toString());

            expect(response.body).not.toHaveProperty('data');
        });

        it('responds 401 rather than 404 for an order that does not exist', async () => {
            const response = await get(new Types.ObjectId().toString());

            expect(response.status).toBe(401);
        });
    });
});
