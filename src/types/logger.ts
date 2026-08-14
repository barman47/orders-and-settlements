type AuthWarning = 'Login failed' | 'Signup failed' | 'Refresh failed';
type AuthInfo = 'Login successful';
type WarningInfo = 'Store owner not found' | 'Storefront order already processed';

type AuthWarningReason = 'Invalid sign up data' |'Invalid sign in data' | 'Email does not exist' | 'Incorrect Password' | 'User already exists' | 'Refresh token reuse detected';

export type WarnPayload = {
    reason: AuthWarningReason;
    [key: string]: unknown;
}

export type ErrorPayload = {
    error: unknown;
    reason?: string;
    [key: string]: unknown;
}

export type LogPayload = {
    storeId?: string;
    [key: string]: unknown;
}

export type WarnMessage = AuthWarning | WarningInfo;
export type InfoMessage = AuthInfo | string;