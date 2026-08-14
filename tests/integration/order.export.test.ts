import request from 'supertest';
import { Application } from 'express';

import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import OrderModel from '@app/models/Order';
import { seedOrder, seedPayment, seedUser } from '../helpers/seed';

const EXPORT_URL = '/api/v1/orders/export';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

const exportRange = (cookie: string, from?: string, to?: string) => {
    const query = new URLSearchParams();

    if (from !== undefined) query.set('from', from);
    if (to !== undefined) query.set('to', to);

    return request(app).get(`${EXPORT_URL}?${query.toString()}`).set('Cookie', cookie);
};

const customers = (response: request.Response): string[] =>
    (response.body.data ?? []).map((order: { customer: string }) => order.customer);

/**
 * `timestamps: true` stamps createdAt on insert, and Mongoose marks the path
 * immutable — a `$set` through the model is silently dropped. The raw driver is
 * the way to plant a specific one for a fixture.
 */
const seedOrderCreatedAt = async (userId: Parameters<typeof seedOrder>[0], customer: string, createdAt: string) => {
    const order = await seedOrder(userId, { customer });

    await OrderModel.collection.updateOne({ _id: order._id }, { $set: { createdAt: new Date(createdAt) } });

    return order;
};

describe(`GET ${EXPORT_URL}`, () => {
    describe('the range', () => {
        const seedAcrossMonths = async () => {
            const user = await seedUser();

            await seedOrderCreatedAt(user._id, 'Before Co', '2026-05-31T00:00:00.000Z');
            await seedOrderCreatedAt(user._id, 'First Day Co', '2026-06-01T00:00:00.000Z');
            await seedOrderCreatedAt(user._id, 'Middle Co', '2026-06-15T12:00:00.000Z');
            await seedOrderCreatedAt(user._id, 'Last Day Co', '2026-06-30T23:00:00.000Z');
            await seedOrderCreatedAt(user._id, 'After Co', '2026-07-01T00:00:00.000Z');

            return { user, cookie: authCookie(user) };
        };

        it('returns the orders created inside it, both bounds included', async () => {
            const { cookie } = await seedAcrossMonths();

            const response = await exportRange(cookie, '2026-06-01', '2026-06-30');

            expect(response.status).toBe(200);
            // Whole UTC days: an order created late on the last day is still inside.
            expect(customers(response).sort()).toEqual(['First Day Co', 'Last Day Co', 'Middle Co']);
        });

        it('leaves out orders on either side of it', async () => {
            const { cookie } = await seedAcrossMonths();

            const response = await exportRange(cookie, '2026-06-01', '2026-06-30');

            expect(customers(response)).not.toContain('Before Co');
            expect(customers(response)).not.toContain('After Co');
        });

        it('orders them by when they were created', async () => {
            const { cookie } = await seedAcrossMonths();

            const response = await exportRange(cookie, '2026-06-01', '2026-06-30');

            expect(customers(response)).toEqual(['First Day Co', 'Middle Co', 'Last Day Co']);
        });

        it('accepts a single-day range', async () => {
            const { cookie } = await seedAcrossMonths();

            const response = await exportRange(cookie, '2026-06-15', '2026-06-15');

            expect(customers(response)).toEqual(['Middle Co']);
        });

        it('returns an empty list when nothing falls inside', async () => {
            const { cookie } = await seedAcrossMonths();

            const response = await exportRange(cookie, '2020-01-01', '2020-01-31');

            expect(response.status).toBe(200);
            expect(response.body.data).toEqual([]);
            expect(response.body.count).toBe(0);
        });
    });

    describe('the payments it carries', () => {
        it('attaches each order its own payments', async () => {
            const user = await seedUser();
            const cookie = authCookie(user);
            const order = await seedOrderCreatedAt(user._id, 'Acme Ltd', '2026-06-10T00:00:00.000Z');
            const other = await seedOrderCreatedAt(user._id, 'Globex Inc', '2026-06-11T00:00:00.000Z');

            await seedPayment(order._id.toString(), { amount: 10 });
            await seedPayment(order._id.toString(), { amount: 15 });
            await seedPayment(other._id.toString(), { amount: 99 });

            const response = await exportRange(cookie, '2026-06-01', '2026-06-30');

            const [acme, globex] = response.body.data;
            expect(acme.payments.map((payment: { amount: number }) => payment.amount).sort()).toEqual([10, 15]);
            expect(globex.payments).toHaveLength(1);
            expect(globex.payments[0].amount).toBe(99);
        });

        it('returns each order\'s payments oldest first', async () => {
            const user = await seedUser();
            const order = await seedOrderCreatedAt(user._id, 'Acme Ltd', '2026-06-10T00:00:00.000Z');

            await seedPayment(order._id.toString(), { amount: 30, date: '2026-06-20T00:00:00.000Z' });
            await seedPayment(order._id.toString(), { amount: 10, date: '2026-06-05T00:00:00.000Z' });
            await seedPayment(order._id.toString(), { amount: 20, date: '2026-06-12T00:00:00.000Z' });

            const response = await exportRange(authCookie(user), '2026-06-01', '2026-06-30');

            // Sorted inside the $lookup pipeline, so the CSV rows read as a
            // timeline rather than in insertion order.
            expect(response.body.data[0].payments.map((payment: { amount: number }) => payment.amount)).toEqual([
                10, 20, 30
            ]);
        });

        it('joins on the id even though payments store it as a string', async () => {
            const user = await seedUser();
            const order = await seedOrderCreatedAt(user._id, 'Acme Ltd', '2026-06-10T00:00:00.000Z');
            await seedPayment(order._id.toString(), { amount: 42 });

            const response = await exportRange(authCookie(user), '2026-06-01', '2026-06-30');

            // PaymentSchema stores orderId as a String while _id is an ObjectId;
            // a plain localField/foreignField $lookup would match nothing.
            expect(response.body.data[0].payments).toHaveLength(1);
            expect(response.body.data[0].payments[0].amount).toBe(42);
        });

        it('gives an unpaid order an empty list rather than leaving the field out', async () => {
            const user = await seedUser();
            await seedOrderCreatedAt(user._id, 'Acme Ltd', '2026-06-10T00:00:00.000Z');

            const response = await exportRange(authCookie(user), '2026-06-01', '2026-06-30');

            expect(response.body.data[0].payments).toEqual([]);
        });

        it('carries the line items too, so the export is self-contained', async () => {
            const user = await seedUser();
            await seedOrderCreatedAt(user._id, 'Acme Ltd', '2026-06-10T00:00:00.000Z');

            const response = await exportRange(authCookie(user), '2026-06-01', '2026-06-30');

            expect(response.body.data[0].lineItems.length).toBeGreaterThan(0);
            expect(response.body.data[0].total).toBeGreaterThan(0);
        });
    });

    describe('ownership', () => {
        it('returns nothing belonging to anybody else', async () => {
            const owner = await seedUser();
            await seedOrderCreatedAt(owner._id, 'Theirs Co', '2026-06-10T00:00:00.000Z');

            const stranger = await seedUser({ email: 'stranger@example.com' });

            const response = await exportRange(authCookie(stranger), '2026-06-01', '2026-06-30');

            expect(response.body.data).toEqual([]);
        });
    });

    describe('an invalid range', () => {
        it.each([
            ['no dates at all', undefined, undefined],
            ['only a start', '2026-06-01', undefined],
            ['only an end', undefined, '2026-06-30']
        ])('responds 400 with %s', async (_label, from, to) => {
            const user = await seedUser();

            const response = await exportRange(authCookie(user), from, to);

            expect(response.status).toBe(400);
            expect(response.body.errors.msg).toBe('Invalid export range');
        });

        it('responds 400 when a bound is not a date', async () => {
            const user = await seedUser();

            const response = await exportRange(authCookie(user), 'last june', '2026-06-30');

            expect(response.status).toBe(400);
            expect(response.body.errors.from).toBe('Invalid start date');
        });

        it('responds 400 when the range runs backwards', async () => {
            const user = await seedUser();

            const response = await exportRange(authCookie(user), '2026-06-30', '2026-06-01');

            expect(response.status).toBe(400);
            expect(response.body.errors.to).toBe('The end date cannot be before the start date');
        });
    });

    describe('route precedence', () => {
        it('is not mistaken for an order id', async () => {
            const user = await seedUser();

            const response = await exportRange(authCookie(user), '2026-06-01', '2026-06-30');

            // GET /orders/:id would answer 400 "Invalid order id" for "export".
            expect(response.status).toBe(200);
            expect(response.body.errors).toBeUndefined();
        });
    });

    describe('without authentication', () => {
        it('responds 401', async () => {
            const response = await request(app).get(`${EXPORT_URL}?from=2026-06-01&to=2026-06-30`);

            expect(response.status).toBe(401);
        });
    });
});
