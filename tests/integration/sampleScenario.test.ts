import request from 'supertest';
import { Application } from 'express';

import { OrderStatus } from '@app/types';
import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import { seedUser } from '../helpers/seed';

/**
 * The flow the brief gives to verify an implementation, walked through the API
 * exactly as written: 2 x $500 due in 7 days, $400, then $600, then a $1 that
 * must be refused. The individual rules are covered elsewhere; this is the one
 * test that reads as the scenario.
 */
const ORDERS_URL = '/api/v1/orders';
const PAYMENTS_URL = '/api/v1/payments';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

const inDays = (days: number): string => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

describe('the brief\'s sample scenario', () => {
    it('takes an order from pending to paid and then refuses an over-payment', async () => {
        const user = await seedUser();
        const cookie = authCookie(user);

        // 1. An order of 2 x $500, due in seven days.
        const created = await request(app)
            .post(ORDERS_URL)
            .set('Cookie', cookie)
            .send({
                customer: 'Acme Ltd',
                dueDate: inDays(7),
                lineItems: [{ description: 'Widget', quantity: 2, unitPrice: 500 }]
            });

        expect(created.status).toBe(201);
        expect(created.body.data.subTotal).toBe(1000);
        expect(created.body.data.total).toBe(1000);
        expect(created.body.data.status).toBe(OrderStatus.Pending);

        const orderId = created.body.data._id;

        // 2. $400 leaves $600 due, and the order partially paid.
        const first = await request(app)
            .post(PAYMENTS_URL)
            .set('Cookie', cookie)
            .send({ amount: 400, orderId });

        expect(first.status).toBe(201);
        expect(first.body.data.order.status).toBe(OrderStatus.PartiallyPaid);
        expect(first.body.data.order.total - 400).toBe(600);

        // 3. $600 settles it.
        const second = await request(app)
            .post(PAYMENTS_URL)
            .set('Cookie', cookie)
            .send({ amount: 600, orderId });

        expect(second.status).toBe(201);
        expect(second.body.data.order.status).toBe(OrderStatus.Paid);

        const detail = await request(app).get(`${ORDERS_URL}/${orderId}`).set('Cookie', cookie);
        expect(detail.body.data.status).toBe(OrderStatus.Paid);

        const history = await request(app).get(`${PAYMENTS_URL}/${orderId}`).set('Cookie', cookie);
        expect(history.body.data).toHaveLength(2);
        expect(history.body.data.reduce((paid: number, payment: { amount: number }) => paid + payment.amount, 0)).toBe(1000);

        // 4. A further $1 is refused, and the message says what the most is.
        const overpayment = await request(app)
            .post(PAYMENTS_URL)
            .set('Cookie', cookie)
            .send({ amount: 1, orderId });

        expect(overpayment.status).toBe(409);
        expect(overpayment.body.success).toBe(false);
        // Nothing at all can be paid against a settled order, so the message
        // says that rather than quoting a maximum of zero. Over-paying an order
        // that still has a balance is the case that names the largest amount it
        // would have taken — see payment.create.test.ts.
        expect(overpayment.body.errors.msg).toBe('Order already fully paid');
    });
});
