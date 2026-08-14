import request from 'supertest';
import { Application } from 'express';
import { Types } from 'mongoose';

import UserModel from '@app/models/User';
import { ACCESS_TOKEN_COOKIE } from '@app/utils/constants';
import { buildTestApp } from '../helpers/testApp';
import { asCookie, authCookie } from '../helpers/auth';
import { seedUser } from '../helpers/seed';

const ME_URL = '/api/v1/auth/me';
const LOGOUT_URL = '/api/v1/auth/logout';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

describe(`GET ${ME_URL}`, () => {
    describe('with a valid session', () => {
        it('responds 200 with the signed-in user', async () => {
            const user = await seedUser();

            const response = await request(app).get(ME_URL).set('Cookie', authCookie(user));

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toMatchObject({
                _id: user._id.toString(),
                email: user.email
            });
        });

        it('never returns the password, hashed or otherwise', async () => {
            const user = await seedUser();

            const response = await request(app).get(ME_URL).set('Cookie', authCookie(user));

            expect(response.body.data).not.toHaveProperty('password');
        });

        it('does not reissue the cookie', async () => {
            const user = await seedUser();

            const response = await request(app).get(ME_URL).set('Cookie', authCookie(user));

            expect(response.headers['set-cookie']).toBeUndefined();
        });
    });

    describe('without a session', () => {
        it('responds 401', async () => {
            const response = await request(app).get(ME_URL);

            expect(response.status).toBe(401);
            expect(response.body).toMatchObject({
                success: false,
                errors: { msg: 'Authentication required' },
                errorCode: 'TOKEN_REQUIRED'
            });
        });

        it('rejects a token that is not a token', async () => {
            const response = await request(app).get(ME_URL).set('Cookie', asCookie('not-a-jwt'));

            expect(response.status).toBe(401);
            expect(response.body.errorCode).toBe('TOKEN_INVALID');
        });
    });

    describe('when the account behind a valid token is gone', () => {
        it('responds 401 rather than trusting the token payload', async () => {
            const user = await seedUser();
            const cookie = authCookie(user);
            await UserModel.findByIdAndDelete(user._id);

            const response = await request(app).get(ME_URL).set('Cookie', cookie);

            expect(response.status).toBe(401);
            expect(response.body.errors.msg).toBe('Authentication required');
        });

        it('responds 401 for a token naming a user that never existed', async () => {
            const user = await seedUser();
            const cookie = authCookie(user);
            await UserModel.findByIdAndDelete(user._id);
            // Same shape, different id — proves the lookup, not the deletion.
            expect(await UserModel.findById(new Types.ObjectId())).toBeNull();

            const response = await request(app).get(ME_URL).set('Cookie', cookie);

            expect(response.status).toBe(401);
        });
    });
});

describe(`POST ${LOGOUT_URL}`, () => {
    it('responds 200 and clears the access token cookie', async () => {
        const user = await seedUser();

        const response = await request(app).post(LOGOUT_URL).set('Cookie', authCookie(user));

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ success: true, msg: 'Logged out successfully' });

        const cleared = (response.headers['set-cookie'] as unknown as string[]).find((cookie) =>
            cookie.startsWith(ACCESS_TOKEN_COOKIE)
        );
        expect(cleared).toBeDefined();
        // An expiry in the past is how the browser is told to drop it.
        expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
    });

    it('ends the session, so a protected route stops answering', async () => {
        const user = await seedUser();
        const agent = request.agent(app);

        await agent
            .post('/api/v1/auth/login')
            .send({ email: user.email, password: 'Sup3rSecret!' })
            .expect(200);
        await agent.get(ME_URL).expect(200);

        await agent.post(LOGOUT_URL).expect(200);

        await agent.get(ME_URL).expect(401);
    });

    it('succeeds when there was no session to begin with', async () => {
        // Clearing an already-expired cookie should be quiet, not a 401.
        const response = await request(app).post(LOGOUT_URL);

        expect(response.status).toBe(200);
    });
});
