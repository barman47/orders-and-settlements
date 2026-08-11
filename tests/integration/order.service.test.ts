import { Types } from 'mongoose';

import { orderService } from '@app/services/api/order.service';
import { EXPECTED_SUB_TOTAL } from '../helpers/factories';
import { seedOrder, seedUser } from '../helpers/seed';

describe('orderService.getOrder', () => {
    it('returns the order with the given id', async () => {
        const user = await seedUser();
        const order = await seedOrder(user._id);

        const found = await orderService.getOrder(order._id.toString());

        expect(found).not.toBeNull();
        expect(found!._id.toString()).toBe(order._id.toString());
        expect(found!.customer).toBe('Acme Corp');
        expect(found!.subTotal).toBe(EXPECTED_SUB_TOTAL);
    });

    it('keeps the owner on the order it returns', async () => {
        const user = await seedUser();
        const order = await seedOrder(user._id);

        const found = await orderService.getOrder(order._id.toString());

        expect(found!.user.toString()).toBe(user._id.toString());
    });

    it('returns a plain object, not a mongoose document', async () => {
        const user = await seedUser();
        const order = await seedOrder(user._id);

        const found = await orderService.getOrder(order._id.toString());

        expect(found).not.toHaveProperty('save');
    });

    it('returns null when no order has that id', async () => {
        expect(await orderService.getOrder(new Types.ObjectId().toString())).toBeNull();
    });

    it.each([
        ['a string that is not hex', 'not-an-object-id'],
        ['an empty string', ''],
        ['the wrong length', 'abc123']
    ])('returns null rather than throwing for %s', async (_label, id) => {
        await expect(orderService.getOrder(id)).resolves.toBeNull();
    });

    // 12-byte strings are valid ObjectIds to mongoose, so they must still query.
    it('does not reject a 12-character id out of hand', async () => {
        await expect(orderService.getOrder('order-id-123')).resolves.toBeNull();
    });

    it('does not return another order when several exist', async () => {
        const user = await seedUser();
        const first = await seedOrder(user._id, { customer: 'First Corp' });
        await seedOrder(user._id, { customer: 'Second Corp' });

        const found = await orderService.getOrder(first._id.toString());

        expect(found!.customer).toBe('First Corp');
    });
});

describe('orderService.getOrders', () => {
    it('returns every order belonging to the user', async () => {
        const user = await seedUser();
        await seedOrder(user._id, { customer: 'First Corp' });
        await seedOrder(user._id, { customer: 'Second Corp' });

        const found = await orderService.getOrders(user._id.toString());

        expect(found).toHaveLength(2);
        expect(found.map((order) => order.customer).sort()).toEqual(['First Corp', 'Second Corp']);
    });

    it('leaves out orders belonging to someone else', async () => {
        const user = await seedUser();
        const other = await seedUser({ email: 'someone.else@example.com' });
        await seedOrder(user._id, { customer: 'Mine' });
        await seedOrder(other._id, { customer: 'Theirs' });

        const found = await orderService.getOrders(user._id.toString());

        expect(found).toHaveLength(1);
        expect(found[0].user.toString()).toBe(user._id.toString());
    });

    it('returns the orders in full', async () => {
        const user = await seedUser();
        await seedOrder(user._id);

        const [found] = await orderService.getOrders(user._id.toString());

        expect(found.customer).toBe('Acme Corp');
        expect(found.subTotal).toBe(EXPECTED_SUB_TOTAL);
        expect(found.total).toBe(EXPECTED_SUB_TOTAL);
        expect(found.lineItems).toHaveLength(2);
    });

    it('returns plain objects, not mongoose documents', async () => {
        const user = await seedUser();
        await seedOrder(user._id);

        const [found] = await orderService.getOrders(user._id.toString());

        expect(found).not.toHaveProperty('save');
    });

    it('returns an empty array when the user has no orders', async () => {
        const user = await seedUser();

        await expect(orderService.getOrders(user._id.toString())).resolves.toEqual([]);
    });

    it('returns an empty array for a user id that matches nobody', async () => {
        const user = await seedUser();
        await seedOrder(user._id);

        await expect(orderService.getOrders(new Types.ObjectId().toString())).resolves.toEqual([]);
    });

    it.each([
        ['a string that is not hex', 'not-an-object-id'],
        ['an empty string', ''],
        ['the wrong length', 'abc123']
    ])('returns an empty array rather than throwing for %s', async (_label, id) => {
        await expect(orderService.getOrders(id)).resolves.toEqual([]);
    });

    // 12-byte strings are valid ObjectIds to mongoose, so they must still query.
    it('does not reject a 12-character id out of hand', async () => {
        await expect(orderService.getOrders('order-id-123')).resolves.toEqual([]);
    });
});
