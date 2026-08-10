import { Document, Types } from 'mongoose';

export interface User {
    _id: Types.ObjectId | string;
    email: string;
    password: string;
}

export type UserDocument = User & Document & {
    getSignedJwtToken: () => string;
    matchPassword: (enteredPassword: string) => Promise<boolean>;
};

export type AuthPayload = Omit<User, 'password'>;
export type RegisterUserPayload = Omit<User, '_id'> & { confirmPassword: string; };
export type LoginPayload = Omit<User, '_id'>;
