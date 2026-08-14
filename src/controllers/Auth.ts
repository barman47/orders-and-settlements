import { Request, Response } from 'express';

import { LoginPayload, RegisterUserPayload } from '@app/types';
import { validateRegisterUser, validateUserLogin } from '@app/utils/validation/auth';
import { logger } from '@app/utils/logger';
import { BadRequestError, UnauthorizedError, ValidationError } from '@app/utils/AppError';
import { authService } from '@app/services/api/auth.service';
import { sendServerResponse } from '@app/utils/sendServerResponse';
import {
    clearRefreshTokenCookie,
    clearTokenCookie,
    issueRefreshToken,
    setTokenCookie
} from '@app/utils/tokenCookie';
import { refreshTokenService } from '@app/services/api/refresh-token.service';
import { REFRESH_TOKEN_COOKIE } from '@app/utils/constants';

export class Auth {
    public async register(req: Request, res: Response): Promise<void> {
        const data = req.body as RegisterUserPayload;

        const { errors, isValid } = validateRegisterUser(data);

        const { password, confirmPassword, ...rest } = data;

        if (!isValid) {
            logger.warn('Signup failed', { reason: 'Invalid sign up data', ...rest });
            throw new ValidationError('Invalid signup data', { errors: { ...errors } });
        }

        const user = await authService.getUserByEmail(data.email);
        if (user) {
            logger.warn('Signup failed', { reason: 'User already exists' });
            throw new BadRequestError('User already exists', { errors: { email: 'Email already exists' } })
        }

        const newUser = await authService.createUser(data);
        newUser.set('password', undefined);
        newUser.set('confirmPassword', undefined);

        setTokenCookie(res, newUser.getSignedJwtToken());
        await issueRefreshToken(res, newUser._id);

        sendServerResponse(res, {
            success: true,
            statusCode: 201,
            data: newUser,
            msg: 'User registered successfully'
        });
    }

    public async login(req: Request, res: Response): Promise<void> {
        const data = req.body as LoginPayload;

        const { errors, isValid } = validateUserLogin(data);
        const { password, email } = data;

        if (!isValid) {
            logger.warn('Login failed', { reason: 'Invalid sign in data', email });
            throw new ValidationError('Invalid sign in data', { errors: { ...errors } });
        }

        const user = await authService.getUserByEmail(email, true);
        if (!user) {
            logger.warn('Login failed', { reason: 'Email does not exist' });
            throw new UnauthorizedError('Invalid email address or password');
        }

        const passwordMatches = await authService.matchPassword(user, password);

        if (!passwordMatches) {
            logger.warn('Login failed', { reason: 'Incorrect Password' });
            throw new UnauthorizedError('Invalid email address or password');
        }
        user.set('password', undefined);
        setTokenCookie(res, user.getSignedJwtToken());
        await issueRefreshToken(res, user._id);

        sendServerResponse(res, {
            success: true,
            statusCode: 200,
            data: user,
            msg: 'Logged in successfully'
        });
    }

    public async me(req: Request, res: Response): Promise<void> {
        const user = await authService.getUserById(req.user!._id.toString());

        if (!user) {
            throw new UnauthorizedError('Authentication required');
        }

        sendServerResponse(res, {
            success: true,
            statusCode: 200,
            data: user
        });
    }

    public async logout(req: Request, res: Response): Promise<void> {
        const presented = req.cookies[REFRESH_TOKEN_COOKIE] as string | undefined;

        if (presented) {
            const stored = await refreshTokenService.find(presented);

            // Clearing the cookie alone would leave a token that still works if
            // it were ever replayed from somewhere else.
            if (stored) {
                await refreshTokenService.revoke(stored._id);
            }
        }

        clearTokenCookie(res);
        clearRefreshTokenCookie(res);

        sendServerResponse(res, {
            success: true,
            statusCode: 200,
            msg: 'Logged out successfully'
        });
    }

    public async refresh(req: Request, res: Response): Promise<void> {
        const presented = req.cookies[REFRESH_TOKEN_COOKIE] as string | undefined;

        if (!presented) {
            throw new UnauthorizedError('Authentication required');
        }

        const stored = await refreshTokenService.find(presented);

        if (!stored) {
            throw new UnauthorizedError('Invalid refresh token');
        }

        if (!refreshTokenService.isUsable(stored)) {
            logger.warn('Refresh failed', { reason: 'Refresh token reuse detected' });
            await refreshTokenService.revokeAllForUser(stored.user);

            clearTokenCookie(res);
            clearRefreshTokenCookie(res);

            throw new UnauthorizedError('Invalid refresh token');
        }

        const user = await authService.getUserById(stored.user.toString());

        if (!user) {
            throw new UnauthorizedError('Authentication required');
        }

        await refreshTokenService.revoke(stored._id);

        setTokenCookie(res, user.getSignedJwtToken());
        await issueRefreshToken(res, user._id);

        sendServerResponse(res, {
            success: true,
            statusCode: 200,
            data: user,
            msg: 'Session refreshed'
        });
    }
}
