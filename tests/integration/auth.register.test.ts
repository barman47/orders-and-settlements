import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Application } from 'express';

import UserModel from '@app/models/User';
import { ACCESS_TOKEN_COOKIE, MINIMUM_PASSWORD_LENGTH } from '@app/utils/constants';
import { buildTestApp } from '../helpers/testApp';
import { getCookie, getCookieValue, validRegisterPayload } from '../helpers/factories';

const REGISTER_URL = '/api/v1/auth/register';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

const register = (payload: unknown) => request(app).post(REGISTER_URL).send(payload as object);

describe(`POST ${REGISTER_URL}`, () => {
    describe('with a valid payload', () => {
        it('responds 201 with the created user and no credentials', async () => {
            const payload = validRegisterPayload();

            const response = await register(payload);

            expect(response.status).toBe(201);
            expect(response.body.success).toBe(true);
            expect(response.body.msg).toBe('User registered successfully');
            expect(response.body.data).toMatchObject({ email: payload.email });
            expect(response.body.data._id).toEqual(expect.any(String));
            expect(response.body.data).not.toHaveProperty('password');
            expect(response.body.data).not.toHaveProperty('confirmPassword');
        });

        it('persists the user', async () => {
            const payload = validRegisterPayload();

            await register(payload);

            const stored = await UserModel.findOne({ email: payload.email });
            expect(stored).not.toBeNull();
            expect(await UserModel.countDocuments()).toBe(1);
        });

        it('stores the password as a bcrypt hash rather than plaintext', async () => {
            const payload = validRegisterPayload();

            await register(payload);

            const stored = await UserModel.findOne({ email: payload.email }).select('+password');
            const hash = stored!.password;

            expect(hash).not.toBe(payload.password);
            expect(hash).toMatch(/^\$2[aby]\$/);
            expect(await bcrypt.compare(payload.password, hash)).toBe(true);
        });

        it('hashes the password exactly as submitted, without trimming', async () => {
            const padded = '  Sup3rSecret!  ';
            const payload = validRegisterPayload({ password: padded, confirmPassword: padded });

            await register(payload);

            const stored = await UserModel.findOne({ email: payload.email }).select('+password');

            expect(await bcrypt.compare(padded, stored!.password)).toBe(true);
            expect(await bcrypt.compare(padded.trim(), stored!.password)).toBe(false);
        });

        it.each([
            ['uppercase', 'JANE.DOE@EXAMPLE.COM'],
            ['surrounding whitespace', '  jane.doe@example.com  '],
            ['both', '  JANE.DOE@EXAMPLE.COM  ']
        ])('normalises an email with %s', async (_label, email) => {
            const response = await register(validRegisterPayload({ email }));

            expect(response.status).toBe(201);
            expect(response.body.data.email).toBe('jane.doe@example.com');
            expect(await UserModel.findOne({ email: 'jane.doe@example.com' })).not.toBeNull();
        });

        it('issues a signed JWT in an httpOnly accessToken cookie', async () => {
            const payload = validRegisterPayload();

            const response = await register(payload);
            const cookie = getCookie(response.headers['set-cookie'] as unknown as string[], ACCESS_TOKEN_COOKIE);

            expect(cookie).toBeDefined();
            expect(cookie).toContain('HttpOnly');
            expect(cookie).toContain('Path=/');
            expect(cookie).toContain('SameSite=Lax');
            expect(cookie).not.toContain('Secure');

            const decoded = jwt.verify(
                getCookieValue(cookie!),
                process.env.JWT_SECRET as string
            ) as jwt.JwtPayload;

            expect(decoded.email).toBe(payload.email);
            expect(decoded._id).toBe(response.body.data._id);
        });
    });

    describe('when the email is already registered', () => {
        it('responds 400 without creating a second user', async () => {
            const payload = validRegisterPayload();
            await register(payload);

            const response = await register(payload);

            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                success: false,
                errors: { msg: 'User already exists', email: 'Email already exists' }
            });
            expect(await UserModel.countDocuments()).toBe(1);
        });

        it.each([
            ['case', 'JANE.DOE@Example.com'],
            ['whitespace', '  jane.doe@example.com  ']
        ])('rejects an address that differs only by %s', async (_label, email) => {
            await register(validRegisterPayload({ email: 'jane.doe@example.com' }));

            const response = await register(validRegisterPayload({ email }));

            expect(response.status).toBe(400);
            expect(response.body.errors.msg).toBe('User already exists');
            expect(await UserModel.countDocuments()).toBe(1);
        });

        it('does not set an accessToken cookie', async () => {
            const payload = validRegisterPayload();
            await register(payload);

            const response = await register(payload);

            expect(response.headers['set-cookie']).toBeUndefined();
        });
    });

    describe('when the payload is invalid', () => {
        it('responds 400 listing every offending field', async () => {
            const response = await register({});

            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                success: false,
                errors: {
                    msg: 'Invalid signup data',
                    email: 'Email Address is required',
                    password: 'Password is required',
                    confirmPassword: 'Confirm your password'
                }
            });
        });

        it('rejects a malformed email address', async () => {
            const response = await register(validRegisterPayload({ email: 'not-an-email' }));

            expect(response.status).toBe(400);
            expect(response.body.errors).toEqual({
                msg: 'Invalid signup data',
                email: 'Invalid Email Address'
            });
        });

        it(`rejects a password shorter than ${MINIMUM_PASSWORD_LENGTH} characters`, async () => {
            const short = 'short';
            const response = await register(
                validRegisterPayload({ password: short, confirmPassword: short })
            );

            expect(response.status).toBe(400);
            expect(response.body.errors).toEqual({
                msg: 'Invalid signup data',
                password: 'Password must be at least 8 characters long'
            });
        });

        it('rejects a mismatched confirmPassword', async () => {
            const response = await register(
                validRegisterPayload({ confirmPassword: 'SomethingElse!' })
            );

            expect(response.status).toBe(400);
            expect(response.body.errors).toEqual({
                msg: 'Invalid signup data',
                confirmPassword: 'Passwords do not match'
            });
        });

        it.each([
            ['a number', 123],
            ['an object', { a: 1 }],
            ['an array', ['x']]
        ])('rejects a non-string email (%s) as a 400, not a 500', async (_label, email) => {
            const response = await register(validRegisterPayload({ email }));

            expect(response.status).toBe(400);
            expect(response.body.errors.email).toBe('Email address must be text');
        });

        it('creates no user and sets no cookie', async () => {
            const response = await register(validRegisterPayload({ email: 'not-an-email' }));

            expect(response.headers['set-cookie']).toBeUndefined();
            expect(await UserModel.countDocuments()).toBe(0);
        });
    });
});
