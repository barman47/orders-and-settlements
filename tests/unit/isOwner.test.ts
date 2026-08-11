import { Types } from 'mongoose';

import isOwner from '@app/utils/isOwner';

describe('isOwner', () => {
    it('is true for two renderings of the same id', () => {
        const id = new Types.ObjectId();

        expect(isOwner(id.toString(), id.toString())).toBe(true);
    });

    it('is false for two different ids', () => {
        expect(isOwner(new Types.ObjectId().toString(), new Types.ObjectId().toString())).toBe(false);
    });

    it('is false when either side is empty', () => {
        const id = new Types.ObjectId().toString();

        expect(isOwner('', id)).toBe(false);
        expect(isOwner(id, '')).toBe(false);
    });

    // The comparison is `===`, so callers must hand it strings — an ObjectId
    // passed straight through would never match its own hex string.
    it('compares hex strings, not object identity', () => {
        const id = new Types.ObjectId();
        const sameIdAgain = new Types.ObjectId(id.toString());

        expect(isOwner(id.toString(), sameIdAgain.toString())).toBe(true);
    });

    it('is case sensitive', () => {
        const id = new Types.ObjectId().toString();

        expect(isOwner(id, id.toUpperCase())).toBe(false);
    });
});
