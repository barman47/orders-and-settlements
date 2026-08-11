import { NextFunction, Request, Response } from 'express';
import { Error as MongooseError } from 'mongoose';

import { globalErrorHandler } from '@app/middleware/errorHandler';
import { NotFoundError } from '@app/utils/AppError';

type FakeResponse = Response & { status: jest.Mock; json: jest.Mock };

const buildResponse = (headersSent = false): FakeResponse => ({
    headersSent,
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis()
} as unknown as FakeResponse);

const handle = (err: unknown, res: FakeResponse = buildResponse()) => {
    const next = jest.fn() as NextFunction;
    globalErrorHandler(err, {} as Request, res, next);

    return { res, next, body: res.json.mock.calls[0]?.[0] };
};

const castError = () => new MongooseError.CastError('ObjectId', 'not-an-object-id', '_id');

describe('globalErrorHandler', () => {
    describe('a mongoose CastError', () => {
        it('responds 400 rather than 500', () => {
            const { res } = handle(castError());

            expect(res.status).toHaveBeenCalledWith(400);
        });

        it('names the offending path in the message', () => {
            const { body } = handle(castError());

            expect(body.errors.msg).toBe('Invalid value for _id');
        });

        it('is not reported as a server fault', () => {
            handle(castError());

            expect(console.error).not.toHaveBeenCalled();
        });
    });

    describe('other errors', () => {
        it('keeps the status code of an AppError', () => {
            const { res } = handle(new NotFoundError('Order does not exist'));

            expect(res.status).toHaveBeenCalledWith(404);
        });

        it('still falls back to 500 for an unknown error', () => {
            const { res } = handle(new Error('boom'));

            expect(res.status).toHaveBeenCalledWith(500);
        });
    });

    it('hands the error on when the response has already been sent', () => {
        const { res, next } = handle(castError(), buildResponse(true));

        expect(res.status).not.toHaveBeenCalled();
        expect(next).toHaveBeenCalled();
    });
});
