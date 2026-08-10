import { LoginPayload, RegisterUserPayload } from '../../src/types';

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

export const getCookie = (setCookieHeader: string[] | undefined, name: string): string | undefined => setCookieHeader?.find((cookie) => cookie.startsWith(`${name}=`));

export const getCookieValue = (cookie: string): string => cookie.split(';')[0].split('=')[1];
