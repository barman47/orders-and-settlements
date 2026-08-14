import { Document, Types } from 'mongoose';

export interface RefreshToken {
    _id: Types.ObjectId;
    user: Types.ObjectId;
    tokenHash: string;
    expiresAt: Date;
    revokedAt: Date | null;
}

export type RefreshTokenDocument = RefreshToken & Document;

export interface IssuedRefreshToken {
    token: string;
    expiresAt: Date;
}
