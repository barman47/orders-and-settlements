import { Request, Response } from 'express';

import { LoginPayload, RegisterUserPayload } from '@app/types';
import { validateRegisterUser, validateUserLogin } from '@app/utils/validation/auth';
import { logger } from '@app/utils/logger';
import { BadRequestError, UnauthorizedError, ValidationError } from '@app/utils/AppError';
import { authService } from '@app/services/api/auth.service';
import { sendServerResponse } from '@app/utils/sendServerResponse';
import { clearTokenCookie, setTokenCookie } from '@app/utils/tokenCookie';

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

    public async logout(_req: Request, res: Response): Promise<void> {
        clearTokenCookie(res);

        sendServerResponse(res, {
            success: true,
            statusCode: 200,
            msg: 'Logged out successfully'
        });
    }
}
