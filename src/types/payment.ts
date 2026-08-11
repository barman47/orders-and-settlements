import { Types } from 'mongoose';

export interface Payment {
    _id: Types.ObjectId;
    amount: number;
    date: Date;
    note?: string;
}
