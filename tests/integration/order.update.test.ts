import request from 'supertest';
import { Application } from 'express';
import { Types } from 'mongoose';

import OrderModel from '@app/models/Order';
import { OrderStatus } from '@app/types';
import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import {
    EXPECTED_SUB_TOTAL,
    EXPECTED_UPDATED_SUB_TOTAL,
    validLineItemPayload,
    validUpdateOrderPayload
} from '../helpers/factories';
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

// The pre('validate') hook forces a new order to pending, so a paid one has to
// be moved there by a second save.
const seedPaidOrderForOwner = async () => {
    const { owner, order } = await seedOrderForOwner();

    order.status = OrderStatus.Paid;
    await order.save();

    return { owner, order };
};

const patch = (id: string, payload: unknown, cookie?: string) => {
    const req = request(app).patch(`${ORDERS_URL}/${id}`);

    if (cookie) {
        req.set('Cookie', cookie);
    }

    return req.send(payload as object);
};

const patchAsOwner = async (payload: unknown = validUpdateOrderPayload()) => {
    const { owner, order } = await seedOrderForOwner();
    const response = await patch(order._id.toString(), payload, authCookie(owner));

    return { owner, order, response };
};

const storedCustomer = async (id: Types.ObjectId) => (await OrderModel.findById(id))!.customer;

describe(`PATCH ${ORDERS_URL}/:id`, () => {
    describe('as the order owner', () => {
        it('responds 200 with the updated order', async () => {
            const { response } = await patchAsOwner();

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.msg).toBe('Order updated successfully');
            expect(response.body.data).toMatchObject({
                customer: 'Globex Corp',
                dueDate: '2026-10-01T00:00:00.000Z'
            });
        });

        it('persists the change', async () => {
            const { order } = await patchAsOwner();

            expect(await storedCustomer(order._id)).toBe('Globex Corp');
        });

        it('replaces the line items rather than appending to them', async () => {
            const { response } = await patchAsOwner();

            expect(response.body.data.lineItems).toHaveLength(1);
            expect(response.body.data.lineItems[0]).toMatchObject({ description: 'Sprocket' });
        });

        it('recomputes subTotal and total from the new line items', async () => {
            const { response } = await patchAsOwner();

            expect(response.body.data.subTotal).toBe(EXPECTED_UPDATED_SUB_TOTAL);
            expect(response.body.data.total).toBe(EXPECTED_UPDATED_SUB_TOTAL);
        });

        it('keeps the id it was given', async () => {
            const { order, response } = await patchAsOwner();

            expect(response.body.data._id).toBe(order._id.toString());
        });

        it('leaves the status alone', async () => {
            const { response } = await patchAsOwner();

            expect(response.body.data.status).toBe(OrderStatus.Pending);
        });

        it('leaves the owner alone', async () => {
            const { owner, response } = await patchAsOwner();

            expect(response.body.data.user).toBe(owner._id.toString());
        });

        it('updates only the order named in the path', async () => {
            const owner = await seedUser();
            const target = await seedOrder(owner._id, { customer: 'First Corp' });
            const other = await seedOrder(owner._id, { customer: 'Second Corp' });

            await patch(target._id.toString(), validUpdateOrderPayload(), authCookie(owner));

            expect(await storedCustomer(other._id)).toBe('Second Corp');
        });
    });

    describe('fields the server owns', () => {
        it.each([
            ['_id', new Types.ObjectId().toString()],
            ['status', OrderStatus.Paid],
            ['subTotal', 1],
            ['total', 1],
            ['user', new Types.ObjectId().toString()]
        ])('responds 400 when the body carries %s', async (field, value) => {
            const { response } = await patchAsOwner(validUpdateOrderPayload({ [field]: value }));

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.errors.msg).toBe('Invalid order data');
            expect(response.body.errors[field]).toBe(`Order ${field} cannot be updated`);
        });

        it('changes nothing when it rejects one', async () => {
            const { order } = await patchAsOwner(
                validUpdateOrderPayload({ status: OrderStatus.Paid })
            );

            expect(await storedCustomer(order._id)).toBe('Acme Corp');
        });
    });

    describe('with an invalid payload', () => {
        it('responds 400 listing every offending field', async () => {
            const { response } = await patchAsOwner({});

            expect(response.status).toBe(400);
            expect(response.body.errors.customer).toBe('Order customer is required');
            expect(response.body.errors.dueDate).toBe('Order due date is required');
        });

        it('reports a line item error against its position in the list', async () => {
            const { response } = await patchAsOwner(
                validUpdateOrderPayload({
                    lineItems: [validLineItemPayload(), validLineItemPayload({ unitPrice: 0 })]
                })
            );

            expect(response.status).toBe(400);
            expect(response.body.errors.lineItems).toEqual([{}, { unitPrice: 'Unit price is required' }]);
        });

        it('responds 400, not 500, for a due date that is not a date', async () => {
            const { response } = await patchAsOwner(validUpdateOrderPayload({ dueDate: 'not-a-date' }));

            expect(response.status).toBe(400);
        });

        it('changes nothing', async () => {
            const { order } = await patchAsOwner({});

            expect(await storedCustomer(order._id)).toBe('Acme Corp');
        });
    });

    describe('when the order is already paid', () => {
        it('responds 409', async () => {
            const { owner, order } = await seedPaidOrderForOwner();

            const response = await patch(order._id.toString(), validUpdateOrderPayload(), authCookie(owner));

            expect(response.status).toBe(409);
            expect(response.body.success).toBe(false);
            expect(response.body.errors.msg).toBe('Order already fully paid for');
        });

        it('does not apply the update', async () => {
            const { owner, order } = await seedPaidOrderForOwner();

            await patch(order._id.toString(), validUpdateOrderPayload(), authCookie(owner));

            expect(await storedCustomer(order._id)).toBe('Acme Corp');
        });
    });

    describe('as a user who does not own the order', () => {
        const asStranger = async () => {
            const { order } = await seedOrderForOwner();
            const stranger = await seedUser({ email: 'someone.else@example.com' });

            const response = await patch(order._id.toString(), validUpdateOrderPayload(), authCookie(stranger));

            return { order, response };
        };

        // The service scopes the lookup by owner, so someone else's order is
        // indistinguishable from a missing one — deliberately not a 403, which
        // would confirm that the id exists.
        it('responds 404', async () => {
            const { order, response } = await asStranger();

            expect(response.status).toBe(404);
            expect(response.body.errors.msg).toBe(`No order found with id ${order._id.toString()}`);
        });

        it('does not apply the update', async () => {
            const { order } = await asStranger();

            expect(await storedCustomer(order._id)).toBe('Acme Corp');
        });
    });

    describe('when no such order exists', () => {
        it('responds 404', async () => {
            const user = await seedUser();
            const id = new Types.ObjectId().toString();

            const response = await patch(id, validUpdateOrderPayload(), authCookie(user));

            expect(response.status).toBe(404);
            expect(response.body.errors.msg).toBe(`No order found with id ${id}`);
        });
    });

    describe('for an id that is not an ObjectId', () => {
        it('responds 400, not 500', async () => {
            const user = await seedUser();

            const response = await patch('not-an-object-id', validUpdateOrderPayload(), authCookie(user));

            expect(response.status).toBe(400);
            expect(response.body.errors.msg).toBe('Invalid order id');
        });
    });

    describe('without authentication', () => {
        it('responds 401', async () => {
            const { order } = await seedOrderForOwner();

            const response = await patch(order._id.toString(), validUpdateOrderPayload());

            expect(response.status).toBe(401);
            expect(response.body).toMatchObject({
                success: false,
                errors: { msg: 'Authentication required' },
                errorCode: 'TOKEN_REQUIRED'
            });
        });

        it('changes nothing', async () => {
            const { order } = await seedOrderForOwner();

            await patch(order._id.toString(), validUpdateOrderPayload());

            expect(await storedCustomer(order._id)).toBe('Acme Corp');
            expect((await OrderModel.findById(order._id))!.subTotal).toBe(EXPECTED_SUB_TOTAL);
        });

        it('rejects before validating the payload', async () => {
            const { order } = await seedOrderForOwner();

            const response = await patch(order._id.toString(), {});

            expect(response.status).toBe(401);
        });
    });
});
