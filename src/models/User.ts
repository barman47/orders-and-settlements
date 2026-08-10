import { Schema, model } from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import { UserDocument as User } from '@app/types';
import { config } from '@app/config';
import { MINIMUM_PASSWORD_LENGTH } from '@app/utils/constants';

const UserSchema = new Schema<User>({
    email: {
        type: String,
        required: [true, 'Email address is required'],
        lowercase: true,
        unique: true,
        match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Invalid email address'],
        trim: true
    },

    password: {
        type: String,
        required: [true, 'Password is required'],
        minlength: [MINIMUM_PASSWORD_LENGTH, 'Password must be at least 8 characters long'],
        select: false,
        trim: true
    }
});

UserSchema.pre('save', async function() {
    if (this.isModified('password')) {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
    }
});

UserSchema.methods.getSignedJwtToken = function () {
    const payload: Partial<User> = {
        _id: this._id,
        email: this.email
    };
    return jwt.sign(payload, config.JWT_SECRET as string, {
        expiresIn: `${config.JWT_EXPIRE}` as any
    }); 
}

UserSchema.methods.matchPassword = async function (enteredPassword: string) {
    return await bcrypt.compare(enteredPassword, this.password);
}

export default model<User>('User', UserSchema);
