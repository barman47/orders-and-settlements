import { Types } from 'mongoose';

export interface LineItem {
    _id: Types.ObjectId | string;
    description: string;
    quantity: number;
    unitPrice: number;
}