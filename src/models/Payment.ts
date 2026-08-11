import { Schema, model } from 'mongoose';

import { PaymentDocument as Payment, PAYMENT_STATUS_VALUES, PaymentStatus } from '@app/types';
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
        required: [true, 'Payment date is required'],
        default: Date.now
    },

    note:  {
        type: String,
        trim: true
    },

    status: {
        type: String,
        enum: { values: PAYMENT_STATUS_VALUES, message: '{VALUE} is not supported a payment status' },
        default: PaymentStatus.Paid
    },

    orderId: {
        type: String,
        required: [true, 'Order ID is required'],
        trim: true
    }
}));

export default model<Payment>('Payment', PaymentSchema);
