import { Types } from 'mongoose';

import { validateOrderIdParam } from '@app/utils/validation/order/params';

describe('validateOrderIdParam', () => {
    describe('a well-formed id', () => {
        it('is valid and reports no errors', () => {
            const { errors, isValid } = validateOrderIdParam(new Types.ObjectId().toString());

            expect(isValid).toBe(true);
            expect(errors).toEqual({});
        });
    });

    describe('a malformed id', () => {
        it.each([
            ['a string that is not hex', 'not-an-object-id'],
            ['an empty string', ''],
            ['the wrong length', 'abc123'],
            ['a 24-character non-hex string', 'zzzzzzzzzzzzzzzzzzzzzzzz'],
            // Mongoose used to accept any 12-byte string as an ObjectId; it no
            // longer does, and the query layer would reject it either way.
            ['a 12-character string', 'order-id-123']
        ])('rejects %s', (_label, id) => {
            const { errors, isValid } = validateOrderIdParam(id);

            expect(isValid).toBe(false);
            expect(errors.id).toBe('Invalid order id');
        });
    });
});
