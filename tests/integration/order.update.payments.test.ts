import request from 'supertest';
import { Application } from 'express';

import OrderModel from '@app/models/Order';
import { OrderStatus } from '@app/types';
import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import { validLineItemPayload, validUpdateOrderPayload } from '../helpers/factories';
import { seedOrder, seedUser } from '../helpers/seed';

const ORDERS_URL = '/api/v1/orders';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

const daysAway = (days: number) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + days);

    return date.toISOString();
};

/**
 * Seeds an order worth `total` and pays `paid` against it through the API, so
 * the payment and the resulting status are produced the way they are in life.
 */
const seedPartlyPaidOrder = async ({ total, paid, dueDate }: { total: number; paid: number; dueDate?: string }) => {
    const owner = await seedUser();
    const order = await seedOrder(owner._id, {
        lineItems: [validLineItemPayload({ description: 'Widget', quantity: 1, unitPrice: total })],
        ...(dueDate ? { dueDate } : {})
    });
    const cookie = authCookie(owner);

    await request(app)
        .post('/api/v1/payments')
        .set('Cookie', cookie)
        .send({ orderId: order._id.toString(), amount: paid });

    return { owner, order, cookie };
};

/** An update whose line items come to `total`. */
const payloadWorth = (total: number) =>
    validUpdateOrderPayload({
        lineItems: [validLineItemPayload({ description: 'Widget', quantity: 1, unitPrice: total })]
    });

const patchOrder = (orderId: string, cookie: string, payload: unknown) =>
    request(app).patch(`${ORDERS_URL}/${orderId}`).set('Cookie', cookie).send(payload as object);

describe(`PATCH ${ORDERS_URL}/:id against what has been paid`, () => {
    describe('when the new total is below the payments already recorded', () => {
        it('responds 409', async () => {
            const { order, cookie } = await seedPartlyPaidOrder({ total: 125, paid: 100 });

            const response = await patchOrder(order._id.toString(), cookie, payloadWorth(50));

            expect(response.status).toBe(409);
            expect(response.body.success).toBe(false);
            expect(response.body.errors.msg).toBe('Order total cannot be less than the payments already recorded');
        });

        it('says by how much, so the error can be acted on', async () => {
            const { order, cookie } = await seedPartlyPaidOrder({ total: 125, paid: 100 });

            const response = await patchOrder(order._id.toString(), cookie, payloadWorth(50));

            expect(response.body.errors.lineItems).toBe('Order total 50 is less than the 100 already paid');
        });

        it('leaves the order exactly as it was', async () => {
            const { order, cookie } = await seedPartlyPaidOrder({ total: 125, paid: 100 });

            await patchOrder(order._id.toString(), cookie, payloadWorth(50));

            const stored = await OrderModel.findById(order._id).lean();
            expect(stored!.total).toBe(125);
            expect(stored!.customer).toBe('Acme Corp');
            expect(stored!.status).toBe(OrderStatus.PartiallyPaid);
        });
    });

    describe('when the new total still covers the payments', () => {
        it('allows a reduction down to what has been paid', async () => {
            const { order, cookie } = await seedPartlyPaidOrder({ total: 125, paid: 100 });

            const response = await patchOrder(order._id.toString(), cookie, payloadWorth(100));

            expect(response.status).toBe(200);
            expect((await OrderModel.findById(order._id).lean())!.total).toBe(100);
        });

        it('settles the order when the new total equals what has been paid', async () => {
            const { order, cookie } = await seedPartlyPaidOrder({ total: 125, paid: 100 });

            await patchOrder(order._id.toString(), cookie, payloadWorth(100));

            // Otherwise the order would be fully paid but still marked
            // partially_paid — and so still editable.
            expect((await OrderModel.findById(order._id).lean())!.status).toBe(OrderStatus.Paid);
        });

        it('keeps a still-outstanding order partially paid', async () => {
            const { order, cookie } = await seedPartlyPaidOrder({ total: 125, paid: 100 });

            await patchOrder(order._id.toString(), cookie, payloadWorth(200));

            const stored = await OrderModel.findById(order._id).lean();
            expect(stored!.total).toBe(200);
            expect(stored!.status).toBe(OrderStatus.PartiallyPaid);
        });

        it('marks it overdue when the edit leaves a balance past the due date', async () => {
            const { order, cookie } = await seedPartlyPaidOrder({ total: 125, paid: 100 });

            await patchOrder(
                order._id.toString(),
                cookie,
                validUpdateOrderPayload({
                    dueDate: daysAway(-5),
                    lineItems: [validLineItemPayload({ description: 'Widget', quantity: 1, unitPrice: 200 })]
                })
            );

            expect((await OrderModel.findById(order._id).lean())!.status).toBe(OrderStatus.Overdue);
        });
    });

    describe('an order with no payments at all', () => {
        it('can still be edited freely', async () => {
            const owner = await seedUser();
            const order = await seedOrder(owner._id);

            const response = await patchOrder(order._id.toString(), authCookie(owner), payloadWorth(1));

            expect(response.status).toBe(200);
            expect((await OrderModel.findById(order._id).lean())!.total).toBe(1);
        });

        it('is left pending rather than restated', async () => {
            const owner = await seedUser();
            const order = await seedOrder(owner._id);

            await patchOrder(order._id.toString(), authCookie(owner), payloadWorth(1));

            // updateOrderStatus has no `pending` branch, so an unpaid order must
            // not be run through it.
            expect((await OrderModel.findById(order._id).lean())!.status).toBe(OrderStatus.Pending);
        });
    });
});
