import UserModel from '@app/models/User';
import { RegisterUserPayload, User, UserDocument } from '@app/types';

class AuthService {
    async createUser (user: RegisterUserPayload): Promise<UserDocument> {
        return UserModel.create(user);
    }

    async getUserByEmail (email: string): Promise<User | null> {
        return UserModel.findOne({ email: email.toString().toLowerCase().trim() }).lean();
    }
}

export const authService: AuthService = new AuthService();