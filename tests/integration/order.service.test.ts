import { Error as MongooseError, Types } from 'mongoose';

import { orderService } from '@app/services/api/order.service';
import { EXPECTED_SUB_TOTAL } from '../helpers/factories';
import { seedOrder, seedUser } from '../helpers/seed';

describe('orderService.getOrder', () => {
    it('returns the order with the given id', async () => {
        const user = await seedUser();
        const order = await seedOrder(user._id);

        const found = await orderService.getOrder(order._id.toString(), user._id.toString());

        expect(found).not.toBeNull();
        expect(found!._id.toString()).toBe(order._id.toString());
        expect(found!.customer).toBe('Acme Corp');
        expect(found!.subTotal).toBe(EXPECTED_SUB_TOTAL);
    });

    it('keeps the owner on the order it returns', async () => {
        const user = await seedUser();
        const order = await seedOrder(user._id);

        const found = await orderService.getOrder(order._id.toString(), user._id.toString());

        expect(found!.user.toString()).toBe(user._id.toString());
    });

    it('returns a plain object, not a mongoose document', async () => {
        const user = await seedUser();
        const order = await seedOrder(user._id);

        const found = await orderService.getOrder(order._id.toString(), user._id.toString());

        expect(found).not.toHaveProperty('save');
    });

    it('returns null when no order has that id', async () => {
        const user = await seedUser();

        expect(
            await orderService.getOrder(new Types.ObjectId().toString(), user._id.toString())
        ).toBeNull();
    });

    // The lookup is scoped to the owner, so someone else's order comes back the
    // same way a missing one does — the caller cannot tell them apart.
    it('returns null for an order belonging to someone else', async () => {
        const owner = await seedUser();
        const order = await seedOrder(owner._id);
        const stranger = await seedUser({ email: 'someone.else@example.com' });

        expect(await orderService.getOrder(order._id.toString(), stranger._id.toString())).toBeNull();
    });

    it('returns null for a user id that matches nobody', async () => {
        const user = await seedUser();
        const order = await seedOrder(user._id);

        expect(
            await orderService.getOrder(order._id.toString(), new Types.ObjectId().toString())
        ).toBeNull();
    });

    // Ids are validated in the controller, so a malformed one reaching the query
    // is a caller bug; the global error handler turns the CastError into a 400.
    it.each([
        ['a string that is not hex', 'not-an-object-id'],
        ['an empty string', ''],
        ['the wrong length', 'abc123'],
        ['a 12-character string', 'order-id-123']
    ])('rejects with a CastError for %s', async (_label, id) => {
        await expect(
            orderService.getOrder(id, new Types.ObjectId().toString())
        ).rejects.toBeInstanceOf(MongooseError.CastError);
    });

    // The user id comes off a verified JWT, so an unusable one is a caller bug.
    it.each([
        ['a string that is not hex', 'not-an-object-id'],
        ['an empty string', ''],
        ['the wrong length', 'abc123']
    ])('rejects with a CastError for a user id that is %s', async (_label, userId) => {
        await expect(
            orderService.getOrder(new Types.ObjectId().toString(), userId)
        ).rejects.toBeInstanceOf(MongooseError.CastError);
    });

    it('does not return another order when several exist', async () => {
        const user = await seedUser();
        const first = await seedOrder(user._id, { customer: 'First Corp' });
        await seedOrder(user._id, { customer: 'Second Corp' });

        const found = await orderService.getOrder(first._id.toString(), user._id.toString());

        expect(found!.customer).toBe('First Corp');
    });
});

describe('orderService.getOrders', () => {
    it('returns every order belonging to the user', async () => {
        const user = await seedUser();
        await seedOrder(user._id, { customer: 'First Corp' });
        await seedOrder(user._id, { customer: 'Second Corp' });

        const { orders, total } = await orderService.getOrders(user._id.toString());

        expect(orders).toHaveLength(2);
        expect(total).toBe(2);
        expect(orders.map((order) => order.customer).sort()).toEqual(['First Corp', 'Second Corp']);
    });

    it('leaves out orders belonging to someone else', async () => {
        const user = await seedUser();
        const other = await seedUser({ email: 'someone.else@example.com' });
        await seedOrder(user._id, { customer: 'Mine' });
        await seedOrder(other._id, { customer: 'Theirs' });

        const { orders } = await orderService.getOrders(user._id.toString());

        expect(orders).toHaveLength(1);
        expect(orders[0].user.toString()).toBe(user._id.toString());
    });

    it('returns the orders in full', async () => {
        const user = await seedUser();
        await seedOrder(user._id);

        const { orders: [found] } = await orderService.getOrders(user._id.toString());

        expect(found.customer).toBe('Acme Corp');
        expect(found.subTotal).toBe(EXPECTED_SUB_TOTAL);
        expect(found.total).toBe(EXPECTED_SUB_TOTAL);
        expect(found.lineItems).toHaveLength(2);
    });

    it('returns plain objects, not mongoose documents', async () => {
        const user = await seedUser();
        await seedOrder(user._id);

        const { orders: [found] } = await orderService.getOrders(user._id.toString());

        expect(found).not.toHaveProperty('save');
    });

    it('returns an empty array when the user has no orders', async () => {
        const user = await seedUser();

        await expect(orderService.getOrders(user._id.toString())).resolves.toMatchObject({ orders: [], total: 0 });
    });

    it('returns an empty array for a user id that matches nobody', async () => {
        const user = await seedUser();
        await seedOrder(user._id);

        await expect(orderService.getOrders(new Types.ObjectId().toString())).resolves.toMatchObject({ orders: [], total: 0 });
    });

    // The user id comes off a verified JWT, so an unusable one is a caller bug.
    it.each([
        ['a string that is not hex', 'not-an-object-id'],
        ['an empty string', ''],
        ['the wrong length', 'abc123'],
        ['a 12-character string', 'order-id-123']
    ])('rejects with a CastError for %s', async (_label, id) => {
        await expect(orderService.getOrders(id)).rejects.toBeInstanceOf(MongooseError.CastError);
    });
});
