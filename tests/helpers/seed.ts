import UserModel from '../../src/models/User';
import { UserDocument } from '../../src/types';
import { validRegisterPayload } from './factories';

export const seedUser = async (
    overrides: Partial<Record<'email' | 'password', unknown>> = {}
): Promise<UserDocument> => UserModel.create(validRegisterPayload(overrides));
