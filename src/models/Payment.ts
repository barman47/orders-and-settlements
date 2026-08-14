import { Schema, model } from 'mongoose';

import { PaymentDocument as Payment, PAYMENT_STATUS_VALUES, PaymentStatus } from '@app/types';
import { MINIMUM_PAYMENT_AMOUNT } from '@app/utils/constants';

const PaymentSchema = new Schema<Payment>(({
    amount: {
        type: Number,
        required: [true, 'Payment amount is required'],
        // Subsumes the old "greater than zero" rule, which is why there is only
        // one constraint here now.
        min: [MINIMUM_PAYMENT_AMOUNT, `Payment amount must be at least ${MINIMUM_PAYMENT_AMOUNT}`]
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

PaymentSchema.index({ orderId: 1, date: 1 });

export default model<Payment>('Payment', PaymentSchema);
