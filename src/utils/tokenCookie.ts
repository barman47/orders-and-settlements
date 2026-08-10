import { CookieOptions, Response } from 'express';

import { config } from '@app/config';
import { ACCESS_TOKEN_COOKIE } from '@app/utils/constants';

const isProduction = config.NODE_ENV === 'production';

// Shared between set and clear: the browser only drops a cookie when path,
// sameSite and secure match the ones it was stored with.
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
