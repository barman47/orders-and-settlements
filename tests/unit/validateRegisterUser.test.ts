import { validateRegisterUser } from '@app/utils/validation/auth';
import { RegisterUserPayload } from '@app/types';
import { MINIMUM_PASSWORD_LENGTH } from '@app/utils/constants';
import { validRegisterPayload } from '../helpers/factories';

const validate = (overrides: Partial<Record<keyof RegisterUserPayload, unknown>> = {}) =>
    validateRegisterUser(validRegisterPayload(overrides));

describe('validateRegisterUser', () => {
    describe('a well-formed payload', () => {
        it('is valid and reports no errors', () => {
            const { errors, isValid } = validate();

            expect(isValid).toBe(true);
            expect(errors).toEqual({});
        });

        it('does not mutate the payload it was given', () => {
            const payload = validRegisterPayload({ email: '  JANE.DOE@EXAMPLE.COM  ' });
            const snapshot = { ...payload };

            validateRegisterUser(payload);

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
        it(`rejects a password shorter than ${MINIMUM_PASSWORD_LENGTH} characters`, () => {
            const short = 'a'.repeat(MINIMUM_PASSWORD_LENGTH - 1);
            const { errors, isValid } = validate({ password: short, confirmPassword: short });

            expect(isValid).toBe(false);
            expect(errors.password).toBe('Password must be at least 8 characters long');
        });

        it(`accepts a password of exactly ${MINIMUM_PASSWORD_LENGTH} characters`, () => {
            const exact = 'a'.repeat(MINIMUM_PASSWORD_LENGTH);
            const { errors, isValid } = validate({ password: exact, confirmPassword: exact });

            expect(isValid).toBe(true);
            expect(errors.password).toBeUndefined();
        });

        it.each([
            ['an empty string', ''],
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s', (_label, password) => {
            const { errors, isValid } = validate({ password, confirmPassword: password });

            expect(isValid).toBe(false);
            expect(errors.password).toBe('Password is required');
        });
    });

    describe('confirmPassword', () => {
        it('rejects a value that does not match the password', () => {
            const { errors, isValid } = validate({ confirmPassword: 'SomethingElse!' });

            expect(isValid).toBe(false);
            expect(errors.confirmPassword).toBe('Passwords do not match');
        });

        it.each([
            ['an empty string', ''],
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s', (_label, confirmPassword) => {
            const { errors, isValid } = validate({ confirmPassword });

            expect(isValid).toBe(false);
            expect(errors.confirmPassword).toBe('Confirm your password');
        });
    });

    describe('non-string input', () => {
        it.each([
            ['a number', 123],
            ['a boolean', true],
            ['an array', ['x']],
            ['an object', {}]
        ])('rejects %s as an email rather than coercing or throwing', (_label, email) => {
            expect(() => validate({ email })).not.toThrow();
            expect(validate({ email }).errors.email).toBe('Email address must be text');
        });

        // The whole point: `.toString()` used to let this satisfy the length
        // rule and be hashed and stored as a password.
        it('rejects a numeric password rather than coercing it', () => {
            const { errors, isValid } = validate({ password: 12345678, confirmPassword: 12345678 });

            expect(isValid).toBe(false);
            expect(errors.password).toBe('Password must be text');
        });
    });

    it('reports every field at once when the payload is empty', () => {
        const { errors, isValid } = validateRegisterUser({} as RegisterUserPayload);

        expect(isValid).toBe(false);
        expect(errors).toEqual({
            email: 'Email Address is required',
            password: 'Password is required',
            confirmPassword: 'Confirm your password'
        });
    });
});
