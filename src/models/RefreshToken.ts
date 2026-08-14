import { Schema, model } from 'mongoose';

import { RefreshTokenDocument } from '@app/types';

const RefreshTokenSchema = new Schema<RefreshTokenDocument>(
    {
        user: {
            type: Schema.Types.ObjectId,
            required: [true, 'Refresh token owner is required'],
            ref: 'User',
            index: true
        },

        tokenHash: {
            type: String,
            required: [true, 'Refresh token hash is required'],
            unique: true
        },

        expiresAt: {
            type: Date,
            required: [true, 'Refresh token expiry is required'],
            // Mongo sweeps expired documents itself, so old rows do not pile up.
            expires: 0
        },

        // Set on rotation and on logout. Kept rather than deleted, so presenting
        // an already-used token can be recognised as reuse.
        revokedAt: {
            type: Date,
            default: null
        }
    },
    { timestamps: true }
);

export default model<RefreshTokenDocument>('RefreshToken', RefreshTokenSchema);
