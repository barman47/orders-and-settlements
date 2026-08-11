import { Types } from 'mongoose';

import OrderModel from '../../src/models/Order';
import UserModel from '../../src/models/User';
import { OrderDocument, UserDocument } from '../../src/types';
import { CreateOrderOverrides, validCreateOrderPayload, validRegisterPayload } from './factories';

export const seedUser = async (
    overrides: Partial<Record<'email' | 'password', unknown>> = {}
): Promise<UserDocument> => UserModel.create(validRegisterPayload(overrides));

export const seedOrder = async (
    user: Types.ObjectId,
    overrides: CreateOrderOverrides = {}
): Promise<OrderDocument> => OrderModel.create({ ...validCreateOrderPayload(overrides), user });
