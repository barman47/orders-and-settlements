import mongoose from 'mongoose';

import { config } from '@app/config';
import OrderModel from '@app/models/Order';
import PaymentModel from '@app/models/Payment';
import UserModel from '@app/models/User';
import { orderService } from '@app/services/api/order.service';
import { CreateLineItemPayload, OrderDocument, OrderStatus } from '@app/types';

const SEED_EMAIL = 'test@example.com';
const SEED_PASSWORD = 'Password123';

/**
 * What each group is for. They add up to 320 — comfortably past the 300 asked
 * for, and past `MAX_ORDERS_LIMIT` so the paging has something to page.
 */
const GROUPS = [
    { name: 'pending', count: 80, overdue: false, payments: 'none' },
    { name: 'partially paid', count: 70, overdue: false, payments: 'some' },
    { name: 'paid in full', count: 90, overdue: false, payments: 'all' },
    { name: 'overdue, part paid', count: 50, overdue: true, payments: 'some' },
    // Past due with nothing paid. These stay `pending` in the database and are
    // only shown as overdue — the case the status filter has to special-case,
    // and the reason it is worth having some in the data.
    { name: 'overdue, nothing paid', count: 30, overdue: true, payments: 'none' }
] as const;

const CUSTOMERS = [
    'Acme Ltd', 'Globex Inc', 'Initech', 'Umbrella Corp', 'Soylent Industries',
    'Stark Supplies', 'Wayne Logistics', 'Cyberdyne Systems', 'Tyrell Corp', 'Vandelay Imports',
    'Hooli', 'Pied Piper', 'Massive Dynamic', 'Nakatomi Trading', 'Gekko & Co',
    'Bluth Company', 'Dunder Mifflin', 'Sterling Cooper', 'Prestige Worldwide', 'Wonka Industries'
];

const PRODUCTS = [
    { description: 'Consulting hours', unitPrice: 180 },
    { description: 'Onsite installation', unitPrice: 450 },
    { description: 'Annual support plan', unitPrice: 1200 },
    { description: 'Replacement parts kit', unitPrice: 85 },
    { description: 'Training workshop', unitPrice: 620 },
    { description: 'Hardware unit', unitPrice: 340 },
    { description: 'Licence seat', unitPrice: 95 },
    { description: 'Freight and handling', unitPrice: 60 }
];

const DAY = 24 * 60 * 60 * 1000;

/**
 * Seeded rather than Math.random, so two runs produce the same data and a bug
 * found against one seeded database can be reproduced against the next.
 */
const random = (() => {
    let state = 20260812;

    return (): number => {
        state |= 0;
        state = (state + 0x6d2b79f5) | 0;
        let drawn = Math.imul(state ^ (state >>> 15), 1 | state);
        drawn = (drawn + Math.imul(drawn ^ (drawn >>> 7), 61 | drawn)) ^ drawn;

        return ((drawn ^ (drawn >>> 14)) >>> 0) / 4294967296;
    };
})();

const between = (min: number, max: number): number => min + Math.floor(random() * (max - min + 1));

const pick = <T>(items: readonly T[]): T => items[between(0, items.length - 1)];

const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY);

const buildLineItems = (): CreateLineItemPayload[] =>
    Array.from({ length: between(1, 4) }, () => {
        const product = pick(PRODUCTS);

        return { ...product, quantity: between(1, 5) };
    });

/**
 * Whole amounts that sum to exactly the total, so a "paid in full" order really
 * does settle and no floating-point dust is left behind.
 */
const splitIntoPayments = (total: number, howMany: number): number[] => {
    const payments: number[] = [];
    let remaining = total;

    for (let paid = 0; paid < howMany - 1; paid += 1) {
        // Never the whole remainder: every instalment has to leave something
        // for the ones after it.
        const amount = Math.max(1, Math.floor(remaining / (howMany - paid + 1)));

        payments.push(amount);
        remaining -= amount;
    }

    payments.push(remaining);

    return payments;
};

/** Somewhere between the order being raised and today — never in the future. */
const paymentDate = (createdAt: Date): Date => {
    const span = Math.max(DAY, Date.now() - createdAt.getTime());

    return new Date(createdAt.getTime() + Math.floor(random() * span));
};

const run = async (): Promise<void> => {
    if (config.NODE_ENV === 'production') {
        throw new Error('Refusing to seed a production database.');
    }

    await mongoose.connect(`${config.MONGO_URI}`);
    console.log(`Connected to ${mongoose.connection.name}`);

    // Scoped to the seed account alone: re-running replaces its data rather
    // than piling a second set of orders on top, and nothing else is touched.
    const existing = await UserModel.findOne({ email: SEED_EMAIL });

    if (existing) {
        const orders = await OrderModel.find({ user: existing._id }, { _id: 1 }).lean();
        const { deletedCount } = await PaymentModel.deleteMany({
            orderId: { $in: orders.map((order) => order._id.toString()) }
        });

        await OrderModel.deleteMany({ user: existing._id });
        await UserModel.deleteOne({ _id: existing._id });

        console.log(`Cleared ${orders.length} existing orders and ${deletedCount} payments for ${SEED_EMAIL}`);
    }

    const user = await UserModel.create({ email: SEED_EMAIL, password: SEED_PASSWORD });

    // Built first, inserted in one go: 320 round trips is a slow way to write
    // 320 small documents.
    const plans = GROUPS.flatMap((group) =>
        Array.from({ length: group.count }, () => ({
            group,
            createdAt: daysFromNow(-between(1, 365)),
            order: {
                customer: pick(CUSTOMERS),
                dueDate: group.overdue ? daysFromNow(-between(1, 120)) : daysFromNow(between(3, 120)),
                lineItems: buildLineItems(),
                user: user._id
            }
        }))
    );

    // insertMany still runs the pre('validate') hook, so subTotal and total are
    // computed from the line items exactly as they are for a real order.
    // The cast is because insertMany infers its return from the payload, which
    // has no `_id` on the line items; what comes back is a saved document.
    const orders = (await OrderModel.insertMany(
        plans.map((plan) => plan.order)
    )) as unknown as OrderDocument[];

    const payments = plans.flatMap((plan, index) => {
        if (plan.group.payments === 'none') {
            return [];
        }

        const order = orders[index];
        const settled = plan.group.payments === 'all';
        // A part-paid order is one that has not settled, so the last instalment
        // is dropped rather than reduced. It therefore needs at least two, or
        // dropping one would leave it with nothing paid at all.
        const instalments = splitIntoPayments(order.total, settled ? between(1, 3) : between(2, 3));
        const recorded = settled ? instalments : instalments.slice(0, -1);

        return recorded.map((amount) => ({
            amount,
            orderId: order._id.toString(),
            date: paymentDate(plan.createdAt)
        }));
    });

    await PaymentModel.insertMany(payments);

    // `createdAt` is immutable to Mongoose, so spreading the orders over the
    // past year — which is what gives the CSV export a range to filter on —
    // has to go through the driver.
    await OrderModel.collection.bulkWrite(
        plans.map((plan, index) => ({
            updateOne: {
                filter: { _id: orders[index]._id },
                update: { $set: { createdAt: plan.createdAt } }
            }
        }))
    );

    // The status comes from the same service the API uses rather than being
    // written directly, so the seeded data cannot disagree with the rules the
    // app enforces. Only paid orders have a balance to restate; the rest are
    // left `pending`, which is what the app itself would leave them as.
    const paidOrders = plans
        .map((plan, index) => ({ plan, order: orders[index] }))
        .filter(({ plan }) => plan.group.payments !== 'none');

    for (const { order } of paidOrders) {
        const recorded = payments.filter((payment) => payment.orderId === order._id.toString());
        const balance = order.total - recorded.reduce((total, payment) => total + payment.amount, 0);

        await orderService.updateOrderStatus(balance, order);
    }

    const counts = await OrderModel.aggregate<{ _id: OrderStatus; count: number }>([
        { $match: { user: user._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
    ]);

    console.log(`\nSeeded ${orders.length} orders and ${payments.length} payments`);
    counts.forEach(({ _id, count }) => console.log(`  ${_id.padEnd(15)} ${count}`));
    console.log(`\nSign in with ${SEED_EMAIL} / ${SEED_PASSWORD}`);
};

run()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
