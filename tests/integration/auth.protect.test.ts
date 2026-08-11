import request from 'supertest';
import jwt from 'jsonwebtoken';
import { Application } from 'express';
import { Types } from 'mongoose';

import { ACCESS_TOKEN_COOKIE } from '@app/utils/constants';
import { buildTestApp } from '../helpers/testApp';
import { asCookie, authCookie } from '../helpers/auth';
import { validCreateOrderPayload } from '../helpers/factories';
import { seedUser } from '../helpers/seed';

const PROTECTED_URL = '/api/v1/orders';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

const post = (cookie?: string) => {
    const req = request(app).post(PROTECTED_URL);
    return (cookie ? req.set('Cookie', cookie) : req).send(validCreateOrderPayload() as object);
};

const signFor = (userId: string, options: jwt.SignOptions = {}) =>
    jwt.sign({ _id: userId, email: 'jane.doe@example.com' }, process.env.JWT_SECRET as string, options);

describe('AuthMiddleware.protect', () => {
    describe('with a usable access token', () => {
        it('lets the request through', async () => {
            const user = await seedUser();

            const response = await post(authCookie(user));

            expect(response.status).toBe(201);
        });

        it('exposes the token subject to the handler as req.user', async () => {
            const user = await seedUser();

            const response = await post(authCookie(user));

            expect(response.body.data.user).toBe(user._id.toString());
        });
    });

    describe('without a usable access token', () => {
        it.each([
            ['no cookie at all', undefined],
            ['an empty cookie', asCookie('')]
        ])('responds 401 TOKEN_REQUIRED for %s', async (_label, cookie) => {
            const response = await post(cookie);

            expect(response.status).toBe(401);
            expect(response.body.errors.msg).toBe('Authentication required');
            expect(response.body.errorCode).toBe('TOKEN_REQUIRED');
        });

        it('responds 401 TOKEN_INVALID for a malformed token', async () => {
            const response = await post(asCookie('not-a-jwt'));

            expect(response.status).toBe(401);
            expect(response.body.errors.msg).toBe('Invalid access token');
            expect(response.body.errorCode).toBe('TOKEN_INVALID');
        });

        it('responds 401 TOKEN_INVALID for a token signed with another secret', async () => {
            const user = await seedUser();
            const forged = jwt.sign({ _id: user._id.toString() }, 'some-other-secret');

            const response = await post(asCookie(forged));

            expect(response.status).toBe(401);
            expect(response.body.errorCode).toBe('TOKEN_INVALID');
        });

        it('responds 401 TOKEN_EXPIRED for an expired token', async () => {
            const user = await seedUser();

            const response = await post(asCookie(signFor(user._id.toString(), { expiresIn: '-1s' })));

            expect(response.status).toBe(401);
            expect(response.body.errors.msg).toBe('Access token expired');
            expect(response.body.errorCode).toBe('TOKEN_EXPIRED');
        });

        it('does not accept the token from an Authorization header', async () => {
            const user = await seedUser();

            const response = await request(app)
                .post(PROTECTED_URL)
                .set('Authorization', `Bearer ${user.getSignedJwtToken()}`)
                .send(validCreateOrderPayload() as object);

            expect(response.status).toBe(401);
            expect(response.body.errorCode).toBe('TOKEN_REQUIRED');
        });

        it('does not reach the handler', async () => {
            const response = await post();

            expect(response.body).not.toHaveProperty('data');
        });
    });

    it('never writes the access token to the console', async () => {
        const user = await seedUser();
        const token = user.getSignedJwtToken();

        await post(asCookie(token));

        const logged = jest
            .mocked(console.log)
            .mock.calls.map((args) => args.map(String).join(' '))
            .join('\n');

        expect(logged).not.toContain(token);
    });

    it('leaves the cookie in place on a rejected request', async () => {
        const response = await post(asCookie('not-a-jwt'));

        expect(response.headers['set-cookie']).toBeUndefined();
    });
});

describe('the routes it guards', () => {
    const id = new Types.ObjectId().toString();

    // Only the unauthenticated case is exercised for the routes whose handlers
    // are still stubs — an authenticated request never gets a response.
    it.each([
        ['POST', PROTECTED_URL],
        ['GET', PROTECTED_URL],
        ['GET', `${PROTECTED_URL}/${id}`],
        ['PATCH', `${PROTECTED_URL}/${id}`],
        ['DELETE', `${PROTECTED_URL}/${id}`]
    ])('responds 401 to an unauthenticated %s %s', async (method, url) => {
        const response = await request(app)[method.toLowerCase() as 'get'](url);

        expect(response.status).toBe(401);
        expect(response.body.errorCode).toBe('TOKEN_REQUIRED');
    });
});

describe('the access token cookie', () => {
    it('is the cookie the login flow sets', async () => {
        await seedUser();

        const login = await request(app)
            .post('/api/v1/auth/login')
            .send({ email: 'jane.doe@example.com', password: 'Sup3rSecret!' });
        const cookie = (login.headers['set-cookie'] as unknown as string[]).find((c) =>
            c.startsWith(`${ACCESS_TOKEN_COOKIE}=`)
        );

        const response = await request(app)
            .post(PROTECTED_URL)
            .set('Cookie', cookie!)
            .send(validCreateOrderPayload() as object);

        expect(response.status).toBe(201);
    });
});
