import { NextFunction, Request, Response } from 'express';
import jwt, { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';

import { config } from '@app/config';
import { AuthPayload } from '@app/types';
import { ForbiddenError, UnauthorizedError } from '@app/utils/AppError';
import { logger } from '@app/utils/logger';
import { ACCESS_TOKEN_COOKIE } from '@app/utils/constants';

export enum AuthErrorCode {
    TOKEN_REQUIRED = 'TOKEN_REQUIRED',
    TOKEN_EXPIRED = 'TOKEN_EXPIRED',
    TOKEN_INVALID = 'TOKEN_INVALID'
}

export class AuthMiddleware {
    public protect(req: Request, _res: Response, next: NextFunction): void {
        let token;
        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
            // Set token from Bearer token
            token = req.headers.authorization.split(' ')[1];
        }

        // Set token from cookie
        else if (req.cookies?.[ACCESS_TOKEN_COOKIE]) {
            token = req.cookies[ACCESS_TOKEN_COOKIE];
        }

        if (!token) {
            return next(new UnauthorizedError('Authentication required', { errorCode: AuthErrorCode.TOKEN_REQUIRED }));
        }

        let decoded: AuthPayload;
        try {
            // Verify token
            decoded = jwt.verify(token, `${config.JWT_SECRET}`) as AuthPayload;
        } catch (err) {
            if (err instanceof TokenExpiredError) {
                return next(new UnauthorizedError('Access token expired', { errorCode: AuthErrorCode.TOKEN_EXPIRED }));
            }

            if (err instanceof JsonWebTokenError) {
                return next(new UnauthorizedError('Invalid access token', { errorCode: AuthErrorCode.TOKEN_INVALID }));
            }

            logger.error('Authentication failed');
            return next(new UnauthorizedError('Authentication failed', { errorCode: AuthErrorCode.TOKEN_INVALID }));
        }

        req.user = decoded;
        next();
    }

    public authorize(...roles: string[]) {
        return (req: Request, _res: Response, next: NextFunction) => {
            if (!roles.includes(req.user.role)) {
                return next(new ForbiddenError('Not authorized to access this resource'));
            }
            next();
        };
    }
}
