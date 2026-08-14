import { validateUserLogin } from '@app/utils/validation/auth';
import { LoginPayload } from '@app/types';
import { MINIMUM_PASSWORD_LENGTH } from '@app/utils/constants';
import { validLoginPayload } from '../helpers/factories';

const validate = (overrides: Partial<Record<keyof LoginPayload, unknown>> = {}) =>
    validateUserLogin(validLoginPayload(overrides));

describe('validateUserLogin', () => {
    describe('a well-formed payload', () => {
        it('is valid and reports no errors', () => {
            const { errors, isValid } = validate();

            expect(isValid).toBe(true);
            expect(errors).toEqual({});
        });

        it('does not mutate the payload it was given', () => {
            const payload = validLoginPayload({ email: '  JANE.DOE@EXAMPLE.COM  ' });
            const snapshot = { ...payload };

            validateUserLogin(payload);

            expect(payload).toEqual(snapshot);
        });
    });

    describe('email', () => {
        it('rejects a malformed address', () => {
            const { errors, isValid } = validate({ email: 'not-an-email' });

            expect(isValid).toBe(false);
            expect(errors.email).toBe('Invalid Email Address');
        });

        it('accepts an address padded with whitespace', () => {
            const { errors, isValid } = validate({ email: '  jane.doe@example.com  ' });

            expect(isValid).toBe(true);
            expect(errors.email).toBeUndefined();
        });

        it('accepts an address in a different case', () => {
            const { errors, isValid } = validate({ email: 'JANE.DOE@EXAMPLE.COM' });

            expect(isValid).toBe(true);
            expect(errors.email).toBeUndefined();
        });

        it.each([
            ['an empty string', ''],
            ['whitespace only', '   '],
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s', (_label, email) => {
            const { errors, isValid } = validate({ email });

            expect(isValid).toBe(false);
            expect(errors.email).toBe('Email Address is required');
        });
    });

    describe('password', () => {
        it.each([
            ['an empty string', ''],
            ['whitespace only', '   '],
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s', (_label, password) => {
            const { errors, isValid } = validate({ password });

            expect(isValid).toBe(false);
            expect(errors.password).toBe('Password is required');
        });

        it(`accepts a password shorter than ${MINIMUM_PASSWORD_LENGTH} characters`, () => {
            const { errors, isValid } = validate({ password: 'a' });

            expect(isValid).toBe(true);
            expect(errors.password).toBeUndefined();
        });

        it('does not require the password to be confirmed', () => {
            const { errors, isValid } = validate();

            expect(isValid).toBe(true);
            expect(errors).not.toHaveProperty('confirmPassword');
        });
    });

    describe('non-string input', () => {
        it.each([
            ['a number', 123],
            ['a boolean', true],
            ['an array', ['x']],
            ['a non-empty object', { a: 1 }]
        ])('rejects %s as an email rather than coercing or throwing', (_label, email) => {
            expect(() => validate({ email })).not.toThrow();
            expect(validate({ email }).errors.email).toBe('Email address must be text');
        });

        it('treats an object email as empty rather than throwing', () => {
            expect(validate({ email: {} }).errors.email).toBe('Email address must be text');
        });

        it('rejects a non-string password rather than coercing it', () => {
            const { errors, isValid } = validate({ password: 12345678 });

            expect(isValid).toBe(false);
            expect(errors.password).toBe('Password must be text');
        });
    });

    it('reports every field at once when the payload is empty', () => {
        const { errors, isValid } = validateUserLogin({} as LoginPayload);

        expect(isValid).toBe(false);
        expect(errors).toEqual({
            email: 'Email Address is required',
            password: 'Password is required'
        });
    });
});
