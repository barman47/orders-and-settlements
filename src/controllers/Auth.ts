import { Request, Response } from 'express';

import { RegisterUserPayload } from '@app/types';
import { validateRegisterUser } from '@app/utils/validation/auth';
import { logger } from '@app/utils/logger';
import { BadRequestError, ValidationError } from '@app/utils/AppError';
import { authService } from '@app/services/api/auth.service';
import { sendServerResponse } from '@app/utils/sendServerResponse';
import { setTokenCookie } from '@app/utils/tokenCookie';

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
            data: newUser
        });
    }
}
