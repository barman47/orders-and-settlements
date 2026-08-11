import { Types } from 'mongoose';

export interface LineItem {
    _id: Types.ObjectId;
    description: string;
    quantity: number;
    unitPrice: number;
}

export type CreateLineItemPayload = Omit<LineItem, '_id'>;
