import { NextFunction, Request, RequestHandler, Response } from 'express';

import { sendErrorResponse } from '@app/utils/sendErrorResponse';
import { NotFoundError } from '@app/utils/AppError';

/**
 * Wraps an async route handler so rejected promises are forwarded to Express's
 * error pipeline via `next(err)`. Express 4 does not do this automatically.
 *
 * Lets handlers drop their own try/catch and rely on `globalErrorHandler`:
 *   router.post('/products', asyncHandler(Product.prototype.create));
 */
export const asyncHandler = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

export const notFoundHandler = (req: Request, res: Response): void => {
    sendErrorResponse(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`), res, 404, 'Not found');
};

export const globalErrorHandler = (err: unknown, _req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) {
        return next(err);
    }
    sendErrorResponse(err, res, 500, 'Something went wrong');
};
