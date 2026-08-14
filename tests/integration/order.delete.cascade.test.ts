import request from 'supertest';
import { Application } from 'express';
import { Types } from 'mongoose';

import OrderModel from '@app/models/Order';
import PaymentModel from '@app/models/Payment';
import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import { seedOrder, seedPayment, seedUser } from '../helpers/seed';

const ORDERS_URL = '/api/v1/orders';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

const seedOrderWithPayments = async () => {
    const owner = await seedUser();
    const order = await seedOrder(owner._id);

    await seedPayment(order._id.toString(), { amount: 10 });
    await seedPayment(order._id.toString(), { amount: 15 });

    return { owner, order, cookie: authCookie(owner) };
};

const deleteOrder = (orderId: string, cookie?: string) => {
    const req = request(app).delete(`${ORDERS_URL}/${orderId}`);

    return cookie ? req.set('Cookie', cookie) : req;
};

describe(`DELETE ${ORDERS_URL}/:id`, () => {
    describe('an order the user owns', () => {
        it('responds 200', async () => {
            const { order, cookie } = await seedOrderWithPayments();

            const response = await deleteOrder(order._id.toString(), cookie);

            expect(response.status).toBe(200);
            expect(response.body).toMatchObject({ success: true, msg: 'Order deleted successfully' });
        });

        it('removes the order', async () => {
            const { order, cookie } = await seedOrderWithPayments();

            await deleteOrder(order._id.toString(), cookie);

            expect(await OrderModel.findById(order._id)).toBeNull();
        });

        it('removes the payments recorded against it', async () => {
            const { order, cookie } = await seedOrderWithPayments();

            await deleteOrder(order._id.toString(), cookie);

            // Otherwise they are orphans: rows pointing at an order that is gone.
            expect(await PaymentModel.countDocuments({ orderId: order._id.toString() })).toBe(0);
        });

        it('leaves an order with no payments deletable', async () => {
            const owner = await seedUser();
            const order = await seedOrder(owner._id);

            const response = await deleteOrder(order._id.toString(), authCookie(owner));

            expect(response.status).toBe(200);
            expect(await OrderModel.findById(order._id)).toBeNull();
        });

        it('touches nothing belonging to another order', async () => {
            const { owner, order, cookie } = await seedOrderWithPayments();
            const survivor = await seedOrder(owner._id, { customer: 'Untouched Co' });
            await seedPayment(survivor._id.toString(), { amount: 99 });

            await deleteOrder(order._id.toString(), cookie);

            expect(await OrderModel.findById(survivor._id)).not.toBeNull();
            expect(await PaymentModel.countDocuments({ orderId: survivor._id.toString() })).toBe(1);
        });
    });

    describe('atomicity', () => {
        it('keeps the order when deleting its payments fails', async () => {
            const { order, cookie } = await seedOrderWithPayments();

            // The second half of the cascade blows up after the order has been
            // removed inside the transaction.
            const deleteMany = jest
                .spyOn(PaymentModel, 'deleteMany')
                .mockRejectedValueOnce(new Error('payment store unavailable') as never);

            const response = await deleteOrder(order._id.toString(), cookie);
            deleteMany.mockRestore();

            expect(response.status).toBe(500);
            // Rolled back: neither half of the delete survives.
            expect(await OrderModel.findById(order._id)).not.toBeNull();
            expect(await PaymentModel.countDocuments({ orderId: order._id.toString() })).toBe(2);
        });
    });

    describe('an order belonging to somebody else', () => {
        it('responds 404 and deletes nothing', async () => {
            const { order } = await seedOrderWithPayments();
            const intruder = await seedUser({ email: 'intruder@example.com' });

            const response = await deleteOrder(order._id.toString(), authCookie(intruder));

            expect(response.status).toBe(404);
            expect(await OrderModel.findById(order._id)).not.toBeNull();
            expect(await PaymentModel.countDocuments({ orderId: order._id.toString() })).toBe(2);
        });
    });

    describe('an order that is not there', () => {
        it('responds 404', async () => {
            const owner = await seedUser();

            const response = await deleteOrder(new Types.ObjectId().toString(), authCookie(owner));

            expect(response.status).toBe(404);
        });
    });

    describe('a malformed id', () => {
        it('responds 400', async () => {
            const owner = await seedUser();

            const response = await deleteOrder('not-an-id', authCookie(owner));

            expect(response.status).toBe(400);
            expect(response.body.errors.msg).toBe('Invalid order id');
        });
    });

    describe('without authentication', () => {
        it('responds 401 and deletes nothing', async () => {
            const { order } = await seedOrderWithPayments();

            const response = await deleteOrder(order._id.toString());

            expect(response.status).toBe(401);
            expect(await OrderModel.findById(order._id)).not.toBeNull();
        });
    });
});
