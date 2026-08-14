export const MINIMUM_PASSWORD_LENGTH = 8;

export const MINIMUM_LINE_ITEM_QUANTITY = 1;

// The smallest amount of money that can be recorded — a payment of a fraction of
// a penny is not one. Kept in step with the PaymentSchema `min`.
export const MINIMUM_PAYMENT_AMOUNT = 0.01;

export const ACCESS_TOKEN_COOKIE = 'accessToken';

export const REFRESH_TOKEN_COOKIE = 'refreshToken';

export const DEFAULT_ORDERS_PAGE = 1;
export const DEFAULT_ORDERS_LIMIT = 20;
export const MAX_ORDERS_LIMIT = 100;
