import { Schema, model } from 'mongoose';

import { LineItem, Order, ORDER_STATUS_VALUES, OrderStatus } from '@app/types';
import isValidTotal from '@app/utils/isValidAmount';

const LineItemSchema = new Schema<LineItem>(({
    description: {
        type: String,
        required: [true, 'Line item name is required'],
        trim: true
    },

    quantity: {
        type: Number,
    },

    unitPrice: {
        type: Number
    }
}));

const OrderSchema = new Schema<Order>(({
    customer: {
        type: String,
        trim: true,
        required: [true, 'Customer name is required']
    },
    
    dueDate: {
        type: Date,
        required: [true, 'Order due date is required']
    },

    lineItems: {
        type: [LineItemSchema]
    },

    status: {
        type: String,
        enum: { values: ORDER_STATUS_VALUES, message: '{VALUE} is not supported as an order status' },
        default: OrderStatus.Penging
    },

    subTotal: {
        type: Number,
        required: [true, 'Order sub-total is required'],
        validate: {
            validator: isValidTotal,
            message: () => ` order sub_total cannot be less than or equal to zero`
        }
    },

    total: {
        type: Number,
        required: [true, 'Order total is required'],
        validate: {
            validator: isValidTotal,
            message: () => ` order total cannot be less than or equal to zero`
        }
    }
}), { timestamps: true });

export default model<Order>('Order', OrderSchema);
