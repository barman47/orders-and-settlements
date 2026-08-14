import UserModel from '@app/models/User';
import { RegisterUserPayload, UserDocument } from '@app/types';

class AuthService {
    async createUser (user: RegisterUserPayload): Promise<UserDocument> {
        return UserModel.create(user);
    }

    async getUserByEmail (email: string, selectPassword?: boolean): Promise<UserDocument | null> {
        return selectPassword ? UserModel.findOne({ email: email.toString().toLowerCase().trim() }).select('+password') : UserModel.findOne({ email: email.toString().toLowerCase().trim() }); 
    }

    async getUserById (id: string): Promise<UserDocument | null> {
        return UserModel.findById(id);
    }

    async matchPassword(user: UserDocument, password: string): Promise<boolean> {
        return await user.matchPassword(password);
    }
}

export const authService: AuthService = new AuthService();
