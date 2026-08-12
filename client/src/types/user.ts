export interface User {
    _id: string;
    email: string;
    password: string;
}

export type AuthUser = Omit<User, 'password'>;
export type RegisterUserPayload = Omit<User, '_id'> & { confirmPassword: string };
export type LoginPayload = Omit<User, '_id'>;
