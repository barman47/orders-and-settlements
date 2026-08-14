import request from 'supertest';
import { Application } from 'express';
import { Types } from 'mongoose';

import OrderModel from '@app/models/Order';
import { OrderStatus } from '@app/types';
import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import { seedOrder, seedUser } from '../helpers/seed';

const ORDERS_URL = '/api/v1/orders';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

// Relative to now, so the suite cannot rot as the hardcoded factory date passes.
const daysAway = (days: number) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + days);

    return date.toISOString();
};

const FUTURE = daysAway(30);
const PAST = daysAway(-30);

/**
 * OrderSchema.pre('validate') forces `pending` on every new order, so a seeded
 * status has to be applied afterwards.
 */
const seedOrderAs = async (
    userId: Types.ObjectId,
    { status, dueDate, customer }: { status: OrderStatus; dueDate: string; customer: string }
) => {
    const order = await seedOrder(userId, { customer, dueDate });

    if (status !== OrderStatus.Pending) {
        await OrderModel.findByIdAndUpdate(order._id, { $set: { status } });
    }

    return order;
};

const listAs = async (cookie: string, status?: string) => {
    const response = await request(app)
        .get(status ? `${ORDERS_URL}?status=${status}` : ORDERS_URL)
        .set('Cookie', cookie);

    return {
        response,
        customers: (response.body.data ?? []).map((order: { customer: string }) => order.customer).sort()
    };
};

describe(`GET ${ORDERS_URL} filtered by status`, () => {
    // One user, one order in each state the dashboard can show.
    const seedEveryState = async () => {
        const user = await seedUser();

        await seedOrderAs(user._id, { status: OrderStatus.Pending, dueDate: FUTURE, customer: 'Pending Co' });
        await seedOrderAs(user._id, { status: OrderStatus.Pending, dueDate: PAST, customer: 'Lapsed Pending Co' });
        await seedOrderAs(user._id, { status: OrderStatus.PartiallyPaid, dueDate: FUTURE, customer: 'Part Paid Co' });
        await seedOrderAs(user._id, { status: OrderStatus.PartiallyPaid, dueDate: PAST, customer: 'Lapsed Part Paid Co' });
        await seedOrderAs(user._id, { status: OrderStatus.Paid, dueDate: FUTURE, customer: 'Paid Co' });
        await seedOrderAs(user._id, { status: OrderStatus.Paid, dueDate: PAST, customer: 'Paid Late Co' });

        return { user, cookie: authCookie(user) };
    };

    describe('with no status', () => {
        it('returns every order', async () => {
            const { cookie } = await seedEveryState();

            const { response, customers } = await listAs(cookie);

            expect(response.status).toBe(200);
            expect(customers).toHaveLength(6);
        });
    });

    describe('status=pending', () => {
        it('returns only orders still awaiting a first payment and not yet lapsed', async () => {
            const { cookie } = await seedEveryState();

            const { customers } = await listAs(cookie, OrderStatus.Pending);

            expect(customers).toEqual(['Pending Co']);
        });
    });

    describe('status=partially_paid', () => {
        it('leaves out one whose due date has passed, which shows as overdue', async () => {
            const { cookie } = await seedEveryState();

            const { customers } = await listAs(cookie, OrderStatus.PartiallyPaid);

            expect(customers).toEqual(['Part Paid Co']);
        });
    });

    describe('status=paid', () => {
        it('returns settled orders whether or not the due date has passed', async () => {
            const { cookie } = await seedEveryState();

            const { customers } = await listAs(cookie, OrderStatus.Paid);

            expect(customers).toEqual(['Paid Co', 'Paid Late Co']);
        });
    });

    describe('status=overdue', () => {
        it('returns every unsettled order past its due date, whatever the stored status', async () => {
            const { cookie } = await seedEveryState();

            const { customers } = await listAs(cookie, OrderStatus.Overdue);

            // The lapsed pending order is stored as `pending`; the API only
            // recomputes status on payment, so filtering on the stored value
            // alone would miss it entirely.
            expect(customers).toEqual(['Lapsed Part Paid Co', 'Lapsed Pending Co']);
        });

        it('never includes a settled order, however late it was paid', async () => {
            const { cookie } = await seedEveryState();

            const { customers } = await listAs(cookie, OrderStatus.Overdue);

            expect(customers).not.toContain('Paid Late Co');
        });

        it('includes one stored as overdue whose due date was later moved forward', async () => {
            const user = await seedUser();
            await seedOrderAs(user._id, {
                status: OrderStatus.Overdue,
                dueDate: FUTURE,
                customer: 'Rescheduled Co'
            });

            const { customers } = await listAs(authCookie(user), OrderStatus.Overdue);

            expect(customers).toEqual(['Rescheduled Co']);
        });
    });

    describe('ownership', () => {
        it('still returns only the caller\'s orders', async () => {
            const { cookie } = await seedEveryState();
            const stranger = await seedUser({ email: 'stranger@example.com' });
            await seedOrderAs(stranger._id, {
                status: OrderStatus.Pending,
                dueDate: FUTURE,
                customer: 'Not Yours Co'
            });

            const { customers } = await listAs(cookie, OrderStatus.Pending);

            expect(customers).toEqual(['Pending Co']);
        });
    });

    describe('with a status that is not a status', () => {
        it('responds 400 rather than silently ignoring it', async () => {
            const { cookie } = await seedEveryState();

            const { response } = await listAs(cookie, 'nearly_paid');

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.errors.msg).toBe('Invalid order filters');
            expect(response.body.errors.status).toBe('nearly_paid is not a supported order status');
        });

        it('returns no orders at all', async () => {
            const { cookie } = await seedEveryState();

            const { response } = await listAs(cookie, 'nearly_paid');

            expect(response.body.data).toBeUndefined();
        });
    });

    describe('with an empty status', () => {
        it('is treated as no filter', async () => {
            const { cookie } = await seedEveryState();

            const { response, customers } = await listAs(cookie, '');

            expect(response.status).toBe(200);
            expect(customers).toHaveLength(6);
        });
    });
});
