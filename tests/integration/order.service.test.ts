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
