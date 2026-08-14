import { CookieOptions, Response } from 'express';
import { Types } from 'mongoose';

import { config } from '@app/config';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from '@app/utils/constants';
import { refreshTokenService } from '@app/services/api/refresh-token.service';

const isProduction = config.NODE_ENV === 'production';

const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/'
};

export const setTokenCookie = (res: Response, token: string): void => {
    // Keep in step with config.JWT_EXPIRE, otherwise the browser keeps sending
    // a cookie the server already rejects.
    res.cookie(ACCESS_TOKEN_COOKIE, token, { ...cookieOptions, maxAge: parseInt(config.JWT_EXPIRE!) });
};

export const clearTokenCookie = (res: Response): void => {
    res.clearCookie(ACCESS_TOKEN_COOKIE, cookieOptions);
};

export const setRefreshTokenCookie = (res: Response, token: string, expiresAt: Date): void => {
    res.cookie(REFRESH_TOKEN_COOKIE, token, { ...cookieOptions, expires: expiresAt });
};

export const clearRefreshTokenCookie = (res: Response): void => {
    res.clearCookie(REFRESH_TOKEN_COOKIE, cookieOptions);
};

export const issueRefreshToken = async (res: Response, userId: Types.ObjectId): Promise<void> => {
    const { token, expiresAt } = await refreshTokenService.issue(userId);

    setRefreshTokenCookie(res, token, expiresAt);
};
