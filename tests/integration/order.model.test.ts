import { Types } from 'mongoose';

import OrderModel from '@app/models/Order';
import { OrderStatus } from '@app/types';
import { validCreateOrderPayload, validLineItemPayload } from '../helpers/factories';
import { seedOrder, seedUser } from '../helpers/seed';

const anOrder = (overrides: Record<string, unknown> = {}) =>
    new OrderModel({ ...validCreateOrderPayload(), user: new Types.ObjectId(), ...overrides });

describe('OrderSchema', () => {
    describe('totals', () => {
        it('derives the subtotal from the line items', async () => {
            const order = await anOrder().save();

            expect(order.subTotal).toBe(125);
        });

        it('derives a total that matches the subtotal', async () => {
            const order = await anOrder().save();

            expect(order.total).toBe(order.subTotal);
        });

        it('overwrites totals assigned before validation', async () => {
            const order = await anOrder({ subTotal: 1, total: 1 }).save();

            expect(order.subTotal).toBe(125);
            expect(order.total).toBe(125);
        });

        it('recomputes the totals when the line items change', async () => {
            const user = await seedUser();
            const order = await seedOrder(user._id);

            order.lineItems.push(validLineItemPayload({ description: 'Doohickey', quantity: 2, unitPrice: 10 }) as never);
            await order.save();

            expect(order.subTotal).toBe(145);
        });

        it('rejects an order with no line items rather than storing a zero total', async () => {
            await expect(anOrder({ lineItems: [] }).save()).rejects.toThrow(
                /sub_total cannot be less than or equal to zero/
            );
        });
    });

    describe('required fields', () => {
        it.each([['customer'], ['dueDate'], ['user']])('rejects an order with no %s', async (field) => {
            await expect(anOrder({ [field]: undefined }).save()).rejects.toThrow(/required/i);
        });

        it('rejects a line item with no description', async () => {
            const order = anOrder({ lineItems: [validLineItemPayload({ description: undefined })] });

            await expect(order.save()).rejects.toThrow(/Line item name is required/);
        });
    });

    describe('status', () => {
        it('defaults to pending', async () => {
            const order = await anOrder().save();

            expect(order.status).toBe(OrderStatus.Pending);
        });

        it.each(['partially_paid', 'paid', 'overdue'])(
            'forces a new order to pending even when %s is supplied',
            async (status) => {
                const order = await anOrder({ status }).save();

                expect(order.status).toBe(OrderStatus.Pending);
            }
        );

        it.each<OrderStatus>([OrderStatus.PartiallyPaid, OrderStatus.Paid, OrderStatus.Overdue])(
            'lets an existing order move to %s',
            async (status) => {
                const user = await seedUser();
                const order = await seedOrder(user._id);

                order.status = status;
                await order.save();

                expect((await OrderModel.findById(order._id))!.status).toBe(status);
            }
        );

        it('rejects an unsupported status', async () => {
            const user = await seedUser();
            const order = await seedOrder(user._id);

            // Cast past OrderStatus: the point is that the schema enum, not the
            // type, is what stops an unsupported status reaching the database.
            order.status = 'settled' as OrderStatus;

            await expect(order.save()).rejects.toThrow(/settled is not supported as an order status/);
        });
    });

    it('trims the customer name', async () => {
        const order = await anOrder({ customer: '  Acme Corp  ' }).save();

        expect(order.customer).toBe('Acme Corp');
    });

    it('timestamps the order', async () => {
        const order = await anOrder().save();

        expect(order.get('createdAt')).toBeInstanceOf(Date);
        expect(order.get('updatedAt')).toBeInstanceOf(Date);
    });
});
