import { UserDocument } from '../../src/types';
import { ACCESS_TOKEN_COOKIE } from '../../src/utils/constants';

export const asCookie = (token: string): string => `${ACCESS_TOKEN_COOKIE}=${token}`;

export const authCookie = (user: UserDocument): string => asCookie(user.getSignedJwtToken());
