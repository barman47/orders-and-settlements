import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Application } from 'express';

import UserModel from '@app/models/User';
import { logger } from '@app/utils/logger';
import { ACCESS_TOKEN_COOKIE } from '@app/utils/constants';
import { buildTestApp } from '../helpers/testApp';
import { getCookie, getCookieValue, validLoginPayload } from '../helpers/factories';
import { seedUser } from '../helpers/seed';

const LOGIN_URL = '/api/v1/auth/login';

const INVALID_CREDENTIALS = {
    success: false,
    errors: { msg: 'Invalid email address or password' }
};

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

const login = (payload: unknown) => request(app).post(LOGIN_URL).send(payload as object);

describe(`POST ${LOGIN_URL}`, () => {
    describe('with correct credentials', () => {
        it('responds 200 with the user and no password', async () => {
            const user = await seedUser();

            const response = await login(validLoginPayload());

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.msg).toBe('Logged in successfully');
            expect(response.body.data).toMatchObject({ email: 'jane.doe@example.com' });
            expect(response.body.data._id).toBe(user._id.toString());
            expect(response.body.data).not.toHaveProperty('password');
        });

        it('issues a signed JWT in an httpOnly accessToken cookie', async () => {
            const user = await seedUser();

            const response = await login(validLoginPayload());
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

            expect(decoded.email).toBe(user.email);
            expect(decoded._id).toBe(user._id.toString());
        });

        it.each([
            ['uppercase', 'JANE.DOE@EXAMPLE.COM'],
            ['surrounding whitespace', '  jane.doe@example.com  '],
            ['both', '  JANE.DOE@EXAMPLE.COM  ']
        ])('accepts an email with %s', async (_label, email) => {
            await seedUser();

            const response = await login(validLoginPayload({ email }));

            expect(response.status).toBe(200);
            expect(response.body.data.email).toBe('jane.doe@example.com');
        });

        it('leaves the stored password hash untouched', async () => {
            const seeded = await seedUser();
            const hashBefore = (await UserModel.findById(seeded._id).select('+password'))!.password;

            await login(validLoginPayload());

            const stored = await UserModel.findById(seeded._id).select('+password');
            expect(stored!.password).toBe(hashBefore);
        });
    });

    describe('with wrong credentials', () => {
        it('responds 401 for an unknown email', async () => {
            const response = await login(validLoginPayload({ email: 'nobody@example.com' }));

            expect(response.status).toBe(401);
            expect(response.body).toEqual(INVALID_CREDENTIALS);
            expect(response.headers['set-cookie']).toBeUndefined();
        });

        it('responds 401 for an incorrect password', async () => {
            await seedUser();

            const response = await login(validLoginPayload({ password: 'WrongPassword!' }));

            expect(response.status).toBe(401);
            expect(response.body).toEqual(INVALID_CREDENTIALS);
            expect(response.headers['set-cookie']).toBeUndefined();
        });

        it('does not reveal whether the email exists', async () => {
            await seedUser();

            const unknownEmail = await login(validLoginPayload({ email: 'nobody@example.com' }));
            const wrongPassword = await login(validLoginPayload({ password: 'WrongPassword!' }));

            expect(unknownEmail.status).toBe(wrongPassword.status);
            expect(unknownEmail.body).toEqual(wrongPassword.body);
        });

        it('treats the password as case sensitive', async () => {
            await seedUser();

            const response = await login(validLoginPayload({ password: 'sup3rsecret!' }));

            expect(response.status).toBe(401);
        });
    });

    describe('when the password contains surrounding whitespace', () => {
        const padded = '  Sup3rSecret!  ';

        it('accepts the password exactly as it was registered', async () => {
            await seedUser({ password: padded });

            const response = await login(validLoginPayload({ password: padded }));

            expect(response.status).toBe(200);
        });

        it('rejects the same password with the whitespace stripped', async () => {
            await seedUser({ password: padded });

            const response = await login(validLoginPayload({ password: padded.trim() }));

            expect(response.status).toBe(401);
        });
    });

    describe('logging', () => {
        let warn: jest.SpyInstance;

        beforeEach(() => {
            warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
        });

        afterEach(() => {
            warn.mockRestore();
        });

        const loggedPayloads = () =>
            warn.mock.calls.map(([, payload]) => JSON.stringify(payload ?? {})).join('\n');

        it.each([
            ['the payload is invalid', validLoginPayload({ email: 'not-an-email' })],
            ['the email is unknown', validLoginPayload({ email: 'nobody@example.com' })],
            ['the password is wrong', validLoginPayload({ password: 'Sup3rSecret!' })]
        ])('never writes the submitted password to the log when %s', async (_label, payload) => {
            await seedUser({ password: 'SomethingElse!' });

            await login(payload);

            expect(warn).toHaveBeenCalledWith('Login failed', expect.any(Object));
            expect(loggedPayloads()).not.toContain('Sup3rSecret!');
            expect(loggedPayloads()).not.toContain('password');
        });

        it('still records the email and reason for a rejected payload', async () => {
            await login(validLoginPayload({ email: 'not-an-email' }));

            expect(warn).toHaveBeenCalledWith('Login failed', {
                reason: 'Invalid sign in data',
                email: 'not-an-email'
            });
        });
    });

    describe('when the payload is invalid', () => {
        it('responds 400 listing every offending field', async () => {
            const response = await login({});

            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                success: false,
                errors: {
                    msg: 'Invalid sign in data',
                    email: 'Email Address is required',
                    password: 'Password is required'
                }
            });
        });

        it('rejects a malformed email address', async () => {
            const response = await login(validLoginPayload({ email: 'not-an-email' }));

            expect(response.status).toBe(400);
            expect(response.body.errors).toEqual({
                msg: 'Invalid sign in data',
                email: 'Invalid Email Address'
            });
        });

        it('rejects a missing password before touching the database', async () => {
            await seedUser();

            const response = await login(validLoginPayload({ password: '' }));

            expect(response.status).toBe(400);
            expect(response.body.errors).toEqual({
                msg: 'Invalid sign in data',
                password: 'Password is required'
            });
        });

        it.each([
            ['a number', 123],
            ['an object', { a: 1 }],
            ['an array', ['x']]
        ])('rejects a non-string email (%s) as a 400, not a 500', async (_label, email) => {
            const response = await login(validLoginPayload({ email }));

            expect(response.status).toBe(400);
            expect(response.body.errors.email).toBe('Email address must be text');
        });

        it('sets no cookie', async () => {
            const response = await login(validLoginPayload({ email: 'not-an-email' }));

            expect(response.headers['set-cookie']).toBeUndefined();
        });
    });
});
