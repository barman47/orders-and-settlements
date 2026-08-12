import { describe, expect, it } from 'vitest';

import { OrderStatus, type Order } from '../../src/types';
import { isOverdue, summariseOrder } from '../../src/utils/orderSummary';

const NOW = new Date('2026-08-12T12:00:00.000Z');

const buildOrder = (overrides: Partial<Order> = {}): Order => ({
    _id: 'order-1',
    customer: 'Acme Ltd',
    dueDate: '2026-08-19T00:00:00.000Z',
    lineItems: [{ _id: 'line-1', description: 'Widget', quantity: 2, unitPrice: 500 }],
    status: OrderStatus.Pending,
    subTotal: 1000,
    total: 1000,
    user: 'user-1',
    ...overrides
});

describe('summariseOrder', () => {
    describe('amounts the API makes knowable', () => {
        it('treats pending as nothing paid and the whole total outstanding', () => {
            const { amountPaid, amountDue } = summariseOrder(buildOrder(), NOW);

            expect(amountPaid).toBe(0);
            expect(amountDue).toBe(1000);
        });

        it('treats paid as the total settled and nothing outstanding', () => {
            const { amountPaid, amountDue } = summariseOrder(buildOrder({ status: OrderStatus.Paid }), NOW);

            expect(amountPaid).toBe(1000);
            expect(amountDue).toBe(0);
        });
    });

    describe('amounts the API hides', () => {
        it.each([OrderStatus.PartiallyPaid, OrderStatus.Overdue])(
            'reports %s amounts as unknown rather than inventing a figure',
            (status) => {
                const { amountPaid, amountDue } = summariseOrder(buildOrder({ status }), NOW);

                expect(amountPaid).toBeNull();
                expect(amountDue).toBeNull();
            }
        );

        it('uses real figures as soon as the API sends them', () => {
            const order = buildOrder({ status: OrderStatus.PartiallyPaid, amountPaid: 400 });

            expect(summariseOrder(order, NOW)).toMatchObject({ amountPaid: 400, amountDue: 600 });
        });
    });

    describe('status shown', () => {
        it('leaves an order due in the future alone', () => {
            expect(summariseOrder(buildOrder(), NOW).status).toBe(OrderStatus.Pending);
        });

        it('marks an unpaid order past its due date overdue, which the API never does on its own', () => {
            const order = buildOrder({ dueDate: '2026-08-01T00:00:00.000Z' });

            expect(order.status).toBe(OrderStatus.Pending);
            expect(summariseOrder(order, NOW).status).toBe(OrderStatus.Overdue);
        });

        it('never marks a settled order overdue, however late it was paid', () => {
            const order = buildOrder({ status: OrderStatus.Paid, dueDate: '2026-08-01T00:00:00.000Z' });

            expect(summariseOrder(order, NOW).status).toBe(OrderStatus.Paid);
            expect(isOverdue(order, NOW)).toBe(false);
        });

        it('still reports the amounts of a part-paid order that has gone overdue', () => {
            const order = buildOrder({
                status: OrderStatus.PartiallyPaid,
                dueDate: '2026-08-01T00:00:00.000Z',
                amountPaid: 400
            });

            expect(summariseOrder(order, NOW)).toEqual({
                status: OrderStatus.Overdue,
                amountPaid: 400,
                amountDue: 600
            });
        });
    });
});
