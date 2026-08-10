type AuthWarning = 
    'Login failed' | 
    'Signup failed' | 
    'Email verification failed' | 
    'Resend Email Verification Failed' | 
    'Forgot password failed' | 
    'Reset password failed' |
    'User not found' |
    'Token refresh failed' |
    'Logout failed' |
    'Session revoke failed' |
    'Order not found';

type AuthInfo = 
    'Login successful' | 
    'Email verification sent' | 
    'Email verified' | 
    'Password reset email sent' | 
    'Password reset successfully' | 
    'Branch switched successfully' | 
    'Logout successful' |
    'Session revoked successfully';

type WarningInfo = 'Store owner not found' | 'Storefront order already processed';

type AuthWarningReason = 
    'Invalid sign in data' | 
    'Email does not exist' | 
    'Incorrect Password' | 
    'Account disabled' | 
    'Store disabled' |
    'Email not verified' | 
    'Store not created' | 
    'Phone not verified' | 
    'Invalid sign up data' |
    'User not found' |
    'User exists' |
    'Invalid email address' |
    'Invalid reset password data' |
    'Invalid reset password token' |
    'Invalid refresh token' |
    'Invalid logout data' |
    'Session not found or already revoked' |
    'Could not find storefront order by transaction reference' |
    'Could not find find store owner by ID' |
    'Duplicate payment webhook for an already completed order';
    

export type WarnPayload = {
    reason: AuthWarningReason;
    userId?: string;
    [key: string]: unknown;
}

export type ErrorPayload = {
    error: unknown;
    reason?: string;
    [key: string]: unknown;
}

export type LogPayload = {
    userId?: string;
    storeId?: string;
    [key: string]: unknown;
}
export type WarnMessage = AuthWarning | WarningInfo;
export type InfoMessage = AuthInfo | string;