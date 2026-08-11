import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ParamsDictionary } from 'express-serve-static-core';

import { sendErrorResponse } from '@app/utils/sendErrorResponse';
import { NotFoundError } from '@app/utils/AppError';


export const asyncHandler = <P = ParamsDictionary>(fn: (req: Request<P>, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler<P> => (req, res, next) => {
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
