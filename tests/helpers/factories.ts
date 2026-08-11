import { CreateLineItemPayload, CreateOrderPayload, CreatePaymentPayload, LoginPayload, Order, RegisterUserPayload, UpdateOrderPayload } from '../../src/types';

// Overrides are `unknown` so tests can post malformed or missing fields.
export const validRegisterPayload = (
    overrides: Partial<Record<keyof RegisterUserPayload, unknown>> = {}
): RegisterUserPayload =>
    ({
        email: 'jane.doe@example.com',
        password: 'Sup3rSecret!',
        confirmPassword: 'Sup3rSecret!',
        ...overrides
    }) as unknown as RegisterUserPayload;

export const validLoginPayload = (
    overrides: Partial<Record<keyof LoginPayload, unknown>> = {}
): LoginPayload =>
    ({
        email: 'jane.doe@example.com',
        password: 'Sup3rSecret!',
        ...overrides
    }) as unknown as LoginPayload;

export const validLineItemPayload = (
    overrides: Partial<Record<keyof CreateLineItemPayload, unknown>> = {}
): CreateLineItemPayload =>
    ({
        description: 'Widget',
        quantity: 2,
        unitPrice: 50,
        ...overrides
    }) as unknown as CreateLineItemPayload;

// `user` is never part of the request body — the controller takes it from the
// access token — so it is left off here and added by seedOrder. The server-owned
// fields are override-able so tests can check they are not honoured.
export type CreateOrderOverrides = Partial<
    Record<keyof CreateOrderPayload | 'status' | 'subTotal' | 'total', unknown>
>;

export const validCreateOrderPayload = (
    overrides: CreateOrderOverrides = {}
): CreateOrderPayload =>
    ({
        customer: 'Acme Corp',
        // A full ISO timestamp, not 'YYYY-MM-DD': see validateCreateOrder.test.ts.
        dueDate: '2026-09-01T00:00:00.000Z',
        lineItems: [
            validLineItemPayload(),
            validLineItemPayload({ description: 'Gizmo', quantity: 1, unitPrice: 25 })
        ],
        ...overrides
    }) as unknown as CreateOrderPayload;

// subTotal for validCreateOrderPayload(): (2 x 50) + (1 x 25).
export const EXPECTED_SUB_TOTAL = 125;

// Every `Order` key is override-able so tests can check that the ones the
// server owns are rejected rather than applied.
export type UpdateOrderOverrides = Partial<Record<keyof Order, unknown>>;

// Deliberately different from validCreateOrderPayload() so a test can tell an
// applied update from an untouched order.
export const validUpdateOrderPayload = (
    overrides: UpdateOrderOverrides = {}
): UpdateOrderPayload =>
    ({
        customer: 'Globex Corp',
        dueDate: '2026-10-01T00:00:00.000Z',
        lineItems: [validLineItemPayload({ description: 'Sprocket', quantity: 3, unitPrice: 30 })],
        ...overrides
    }) as unknown as UpdateOrderPayload;

// subTotal for validUpdateOrderPayload(): 3 x 30.
export const EXPECTED_UPDATED_SUB_TOTAL = 90;

// `date` and `status` are server-owned, so they are left off the payload here
// but stay override-able so tests can check the server does not take them.
export type CreatePaymentOverrides = Partial<
    Record<keyof CreatePaymentPayload | 'date' | 'status', unknown>
>;

// orderId has no default: every caller pairs the payment with an order it
// seeded, and an id that matches nothing changes what is under test.
export const validCreatePaymentPayload = (
    orderId: string,
    overrides: CreatePaymentOverrides = {}
): CreatePaymentPayload =>
    ({
        amount: 25,
        note: 'First instalment',
        orderId,
        ...overrides
    }) as unknown as CreatePaymentPayload;

export const getCookie = (setCookieHeader: string[] | undefined, name: string): string | undefined => setCookieHeader?.find((cookie) => cookie.startsWith(`${name}=`));

export const getCookieValue = (cookie: string): string => cookie.split(';')[0].split('=')[1];
