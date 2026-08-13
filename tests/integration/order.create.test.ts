import request from 'supertest';
import { Application } from 'express';
import { Types } from 'mongoose';

import OrderModel from '@app/models/Order';
import { OrderStatus } from '@app/types';
import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import { EXPECTED_SUB_TOTAL, validCreateOrderPayload, validLineItemPayload } from '../helpers/factories';
import { seedUser } from '../helpers/seed';

const ORDERS_URL = '/api/v1/orders';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

const createOrder = async (payload: unknown = validCreateOrderPayload()) => {
    const user = await seedUser();
    const response = await request(app)
        .post(ORDERS_URL)
        .set('Cookie', authCookie(user))
        .send(payload as object);

    return { user, response };
};

describe(`POST ${ORDERS_URL}`, () => {
    describe('with a valid payload', () => {
        it('responds 201 with the created order', async () => {
            const { response } = await createOrder();

            expect(response.status).toBe(201);
            expect(response.body.success).toBe(true);
            expect(response.body.msg).toBe('Order created successfully');
            expect(response.body.data).toMatchObject({
                customer: 'Acme Corp',
                dueDate: '2026-09-01T00:00:00.000Z'
            });
            expect(response.body.data._id).toEqual(expect.any(String));
        });

        it('persists the order', async () => {
            const { response } = await createOrder();

            const stored = await OrderModel.findById(response.body.data._id);

            expect(stored).not.toBeNull();
            expect(stored!.customer).toBe('Acme Corp');
        });

        it('owns the order with the authenticated user', async () => {
            const { user, response } = await createOrder();

            expect(response.body.data.user).toBe(user._id.toString());

            const stored = await OrderModel.findById(response.body.data._id);
            expect(stored!.user.toString()).toBe(user._id.toString());
        });

        it('starts the order as pending', async () => {
            const { response } = await createOrder();

            expect(response.body.data.status).toBe(OrderStatus.Pending);
        });

        it('gives every line item its own id', async () => {
            const { response } = await createOrder();

            const ids = response.body.data.lineItems.map((lineItem: { _id: string }) => lineItem._id);

            expect(ids).toHaveLength(2);
            expect(new Set(ids).size).toBe(2);
            ids.forEach((id: string) => expect(Types.ObjectId.isValid(id)).toBe(true));
        });

        it('computes the subtotal from the line items', async () => {
            const { response } = await createOrder();

            expect(response.body.data.subTotal).toBe(EXPECTED_SUB_TOTAL);
        });

        it('computes a total that matches the subtotal', async () => {
            const { response } = await createOrder();

            expect(response.body.data.total).toBe(EXPECTED_SUB_TOTAL);
        });

        it('timestamps the order', async () => {
            const { response } = await createOrder();

            expect(response.body.data.createdAt).toEqual(expect.any(String));
            expect(response.body.data.updatedAt).toEqual(expect.any(String));
        });
    });

    describe('fields the client is not allowed to set', () => {
        it('recomputes subTotal and total instead of trusting the body', async () => {
            const { response } = await createOrder(
                validCreateOrderPayload({ subTotal: 1, total: 1 })
            );

            expect(response.status).toBe(201);
            expect(response.body.data.subTotal).toBe(EXPECTED_SUB_TOTAL);
            expect(response.body.data.total).toBe(EXPECTED_SUB_TOTAL);
        });

        it('ignores a status supplied by the client', async () => {
            const { response } = await createOrder(validCreateOrderPayload({ status: OrderStatus.Paid }));

            expect(response.body.data.status).toBe(OrderStatus.Pending);
        });

        it('ignores a user supplied by the client', async () => {
            const someoneElse = await seedUser({ email: 'someone.else@example.com' });

            const { user, response } = await createOrder(
                validCreateOrderPayload({ user: someoneElse._id.toString() })
            );

            expect(response.body.data.user).toBe(user._id.toString());
        });
    });

    describe('with an invalid payload', () => {
        it('responds 400 listing every offending field', async () => {
            const { response } = await createOrder({});

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.errors.msg).toBe('Invalid order data');
            expect(response.body.errors.customer).toBe('Order customer is required');
            expect(response.body.errors.dueDate).toBe('Order due date is required');
        });

        it('reports a line item error against its position in the list', async () => {
            const { response } = await createOrder(
                validCreateOrderPayload({
                    lineItems: [validLineItemPayload(), validLineItemPayload({ unitPrice: 0 })]
                })
            );

            expect(response.status).toBe(400);
            expect(response.body.errors.lineItems).toEqual([{}, { unitPrice: 'Unit price is required' }]);
        });

        it.each([
            ['a missing description', { description: undefined }],
            ['a zero quantity', { quantity: 0 }],
            ['a fractional quantity', { quantity: 0.5 }],
            ['a negative unit price', { unitPrice: -5 }],
            ['a non-numeric quantity', { quantity: 'two' }]
        ])('responds 400, not 500, for a line item with %s', async (_label, overrides) => {
            const { response } = await createOrder(
                validCreateOrderPayload({ lineItems: [validLineItemPayload(overrides)] })
            );

            expect(response.status).toBe(400);
        });

        it('responds 400, not 500, when lineItems is not an array', async () => {
            const { response } = await createOrder(validCreateOrderPayload({ lineItems: 'Widget' }));

            expect(response.status).toBe(400);
            expect(response.body.errors.lineItems).toHaveLength(1);
        });

        it('responds 400, not 500, for a due date that is not a date', async () => {
            const { response } = await createOrder(validCreateOrderPayload({ dueDate: 'not-a-date' }));

            expect(response.status).toBe(400);
        });

        it('persists nothing when the payload is rejected', async () => {
            await createOrder({});

            expect(await OrderModel.countDocuments()).toBe(0);
        });
    });

    describe('without authentication', () => {
        it('responds 401', async () => {
            const response = await request(app).post(ORDERS_URL).send(validCreateOrderPayload());

            expect(response.status).toBe(401);
            expect(response.body).toMatchObject({
                success: false,
                errors: { msg: 'Authentication required' },
                errorCode: 'TOKEN_REQUIRED'
            });
        });

        it('persists nothing', async () => {
            await request(app).post(ORDERS_URL).send(validCreateOrderPayload());

            expect(await OrderModel.countDocuments()).toBe(0);
        });

        it('rejects before validating the payload', async () => {
            const response = await request(app).post(ORDERS_URL).send({});

            expect(response.status).toBe(401);
        });
    });
});
