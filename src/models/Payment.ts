import { Schema, model } from 'mongoose';

import { Payment } from '@app/types';
import isValidAmount from '@app/utils/isValidAmount';

const PaymentSchema = new Schema<Payment>(({
    amount: {
        type: Number,
        required: [true, 'Payment amount is required'],
        validate: {
            validator: isValidAmount,
            message: () => `Payment amount ({VALUE}) cannot be less than or equal to zero`
        }
    },

    date: {
        type: Date,
        required: [true, 'Payment date is required']
    },

    note:  {
        type: String,
        trim: true
    }
}));

export default model<Payment>('Payment', PaymentSchema);
