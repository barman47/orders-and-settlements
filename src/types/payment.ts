import { Types } from 'mongoose';

export interface Payment {
    _id: Types.ObjectId | string;
    amount: number;
    date: Date;
    note?: string;
}
