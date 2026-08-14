import crypto from 'crypto';
import { Types } from 'mongoose';

import RefreshTokenModel from '@app/models/RefreshToken';
import { config } from '@app/config';
import { IssuedRefreshToken, RefreshTokenDocument } from '@app/types';

class RefreshTokenService {
    private generate(): string {
        return crypto.randomBytes(48).toString('base64url');
    }

    private hash(token: string): string {
        return crypto.createHmac('sha256', `${config.REFRESH_TOKEN_SECRET}`).update(token).digest('hex');
    }

    private expiry(): Date {
        return new Date(Date.now() + parseInt(`${config.REFRESH_TOKEN_EXPIRE}`));
    }

    async issue(userId: Types.ObjectId): Promise<IssuedRefreshToken> {
        const token = this.generate();
        const expiresAt = this.expiry();

        await RefreshTokenModel.create({ user: userId, tokenHash: this.hash(token), expiresAt });

        return { token, expiresAt };
    }

    async find(token: string): Promise<RefreshTokenDocument | null> {
        return RefreshTokenModel.findOne({ tokenHash: this.hash(token) });
    }

    async revoke(tokenId: Types.ObjectId): Promise<void> {
        await RefreshTokenModel.updateOne({ _id: tokenId }, { $set: { revokedAt: new Date() } });
    }

    async revokeAllForUser(userId: Types.ObjectId): Promise<void> {
        await RefreshTokenModel.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    }

    isUsable(refreshToken: RefreshTokenDocument): boolean {
        return refreshToken.revokedAt === null && refreshToken.expiresAt.getTime() > Date.now();
    }
}

export const refreshTokenService: RefreshTokenService = new RefreshTokenService();
