import request from 'supertest';
import { Application } from 'express';

import RefreshTokenModel from '@app/models/RefreshToken';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from '@app/utils/constants';
import { buildTestApp } from '../helpers/testApp';
import { asCookie } from '../helpers/auth';
import { validRegisterPayload } from '../helpers/factories';

const REGISTER_URL = '/api/v1/auth/register';
const LOGIN_URL = '/api/v1/auth/login';
const REFRESH_URL = '/api/v1/auth/refresh';
const LOGOUT_URL = '/api/v1/auth/logout';
const ME_URL = '/api/v1/auth/me';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

const cookiesOf = (response: request.Response): string[] =>
    (response.headers['set-cookie'] as unknown as string[]) ?? [];

const cookieValue = (response: request.Response, name: string): string | undefined => {
    const header = cookiesOf(response).find((cookie) => cookie.startsWith(`${name}=`));

    return header?.split(';')[0].split('=')[1];
};

/** Signs up and hands back the refresh token the browser would be holding. */
const signUp = async () => {
    const response = await request(app).post(REGISTER_URL).send(validRegisterPayload());

    return { response, refreshToken: cookieValue(response, REFRESH_TOKEN_COOKIE)! };
};

const refreshWith = (token: string) =>
    request(app).post(REFRESH_URL).set('Cookie', `${REFRESH_TOKEN_COOKIE}=${token}`);

describe(`POST ${REFRESH_URL}`, () => {
    describe('when signing up or in', () => {
        it('issues a refresh token alongside the access token', async () => {
            const { response } = await signUp();

            expect(cookieValue(response, ACCESS_TOKEN_COOKIE)).toBeDefined();
            expect(cookieValue(response, REFRESH_TOKEN_COOKIE)).toBeDefined();
        });

        it('stores it hashed, never in the clear', async () => {
            const { refreshToken } = await signUp();

            const stored = await RefreshTokenModel.findOne();

            expect(stored).not.toBeNull();
            expect(stored!.tokenHash).not.toBe(refreshToken);
            // A dump of this collection is not a set of working credentials.
            expect(await RefreshTokenModel.findOne({ tokenHash: refreshToken })).toBeNull();
        });

        it('issues a separate token for each sign-in', async () => {
            await signUp();
            await request(app)
                .post(LOGIN_URL)
                .send({ email: validRegisterPayload().email, password: 'Sup3rSecret!' })
                .expect(200);

            expect(await RefreshTokenModel.countDocuments({ revokedAt: null })).toBe(2);
        });
    });

    describe('with a usable refresh token', () => {
        it('responds 200 with a fresh access token', async () => {
            const { refreshToken } = await signUp();

            const response = await refreshWith(refreshToken);

            expect(response.status).toBe(200);
            expect(response.body).toMatchObject({ success: true, msg: 'Session refreshed' });
            expect(cookieValue(response, ACCESS_TOKEN_COOKIE)).toBeDefined();
        });

        it('rotates the refresh token rather than reusing it', async () => {
            const { refreshToken } = await signUp();

            const response = await refreshWith(refreshToken);
            const rotated = cookieValue(response, REFRESH_TOKEN_COOKIE);

            expect(rotated).toBeDefined();
            expect(rotated).not.toBe(refreshToken);
        });

        it('the new access token actually works', async () => {
            const { refreshToken } = await signUp();

            const refreshed = await refreshWith(refreshToken);
            const accessToken = cookieValue(refreshed, ACCESS_TOKEN_COOKIE)!;

            await request(app).get(ME_URL).set('Cookie', asCookie(accessToken)).expect(200);
        });

        it('revokes the token it was given', async () => {
            const { refreshToken } = await signUp();

            await refreshWith(refreshToken);

            expect(await RefreshTokenModel.countDocuments({ revokedAt: { $ne: null } })).toBe(1);
        });
    });

    describe('when a token is presented twice', () => {
        it('refuses the second attempt', async () => {
            const { refreshToken } = await signUp();
            await refreshWith(refreshToken).expect(200);

            const response = await refreshWith(refreshToken);

            expect(response.status).toBe(401);
            expect(response.body.errors.msg).toBe('Invalid refresh token');
        });

        it('ends every session for that user, not just this one', async () => {
            const { refreshToken } = await signUp();
            const rotated = cookieValue(await refreshWith(refreshToken), REFRESH_TOKEN_COOKIE)!;

            // The old token surfacing again means someone has a copy; there is
            // no way to tell the thief from the victim, so both are signed out.
            await refreshWith(refreshToken).expect(401);

            expect(await RefreshTokenModel.countDocuments({ revokedAt: null })).toBe(0);
            await refreshWith(rotated).expect(401);
        });
    });

    describe('with nothing usable', () => {
        it('responds 401 when no refresh cookie is sent', async () => {
            const response = await request(app).post(REFRESH_URL);

            expect(response.status).toBe(401);
            expect(response.body.errors.msg).toBe('Authentication required');
        });

        it('responds 401 for a token that was never issued', async () => {
            await signUp();

            const response = await refreshWith('not-a-real-token');

            expect(response.status).toBe(401);
            expect(response.body.errors.msg).toBe('Invalid refresh token');
        });

        it('responds 401 for an expired token', async () => {
            const { refreshToken } = await signUp();
            await RefreshTokenModel.updateOne({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });

            const response = await refreshWith(refreshToken);

            expect(response.status).toBe(401);
        });
    });

    describe('after logging out', () => {
        it('revokes the stored token', async () => {
            const { refreshToken } = await signUp();

            await request(app)
                .post(LOGOUT_URL)
                .set('Cookie', `${REFRESH_TOKEN_COOKIE}=${refreshToken}`)
                .expect(200);

            expect(await RefreshTokenModel.countDocuments({ revokedAt: null })).toBe(0);
        });

        it('the refresh token stops working, so the session cannot be resurrected', async () => {
            const { refreshToken } = await signUp();
            await request(app).post(LOGOUT_URL).set('Cookie', `${REFRESH_TOKEN_COOKIE}=${refreshToken}`);

            const response = await refreshWith(refreshToken);

            expect(response.status).toBe(401);
        });

        it('clears both cookies', async () => {
            const { refreshToken } = await signUp();

            const response = await request(app)
                .post(LOGOUT_URL)
                .set('Cookie', `${REFRESH_TOKEN_COOKIE}=${refreshToken}`);

            const cleared = cookiesOf(response);
            expect(cleared.some((cookie) => cookie.startsWith(ACCESS_TOKEN_COOKIE))).toBe(true);
            expect(cleared.some((cookie) => cookie.startsWith(REFRESH_TOKEN_COOKIE))).toBe(true);
        });
    });
});
