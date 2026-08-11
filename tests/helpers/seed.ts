import { Types } from 'mongoose';

import OrderModel from '../../src/models/Order';
import PaymentModel from '../../src/models/Payment';
import UserModel from '../../src/models/User';
import { OrderDocument, PaymentDocument, UserDocument } from '../../src/types';
import { CreateOrderOverrides, CreatePaymentOverrides, validCreateOrderPayload, validCreatePaymentPayload, validRegisterPayload } from './factories';

export const seedUser = async (
    overrides: Partial<Record<'email' | 'password', unknown>> = {}
): Promise<UserDocument> => UserModel.create(validRegisterPayload(overrides));

export const seedOrder = async (
    user: Types.ObjectId,
    overrides: CreateOrderOverrides = {}
): Promise<OrderDocument> => OrderModel.create({ ...validCreateOrderPayload(overrides), user });

export const seedPayment = async (
    orderId: string,
    overrides: CreatePaymentOverrides = {}
): Promise<PaymentDocument> => PaymentModel.create(validCreatePaymentPayload(orderId, overrides));
