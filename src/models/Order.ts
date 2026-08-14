import { Schema, model } from 'mongoose';

import { LineItem, OrderDocument as Order, ORDER_STATUS_VALUES, OrderStatus } from '@app/types';
import isValidTotal from '@app/utils/isValidAmount';
import { MINIMUM_LINE_ITEM_QUANTITY } from '@app/utils/constants';
import { orderService } from '@app/services/api/order.service';

const LineItemSchema = new Schema<LineItem>(({
    description: {
        type: String,
        required: [true, 'Line item name is required'],
        trim: true
    },

    quantity: {
        type: Number,
        required: [true, 'Quantity is required'],
        min: [MINIMUM_LINE_ITEM_QUANTITY, `Quantity must be at least ${MINIMUM_LINE_ITEM_QUANTITY}`]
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
        default: OrderStatus.Pending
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
            message: () => `Order total cannot be less than or equal to zero`
        }
    },

    user: {
        type: Schema.Types.ObjectId,
        required: [true, 'Order owner is required'],
        ref: 'User'
    }
}), { timestamps: true });

OrderSchema.index({ user: 1, dueDate: 1, _id: 1 });
OrderSchema.index({ user: 1, status: 1, dueDate: 1, _id: 1 });
OrderSchema.index({ user: 1, createdAt: 1 });

OrderSchema.pre('validate', function () {
    const { subTotal, total } = orderService.getTotals(this.lineItems);
    this.subTotal = subTotal;
    this.total = total;
    
    if (this.isNew) {
        this.status = OrderStatus.Pending;
    }
});

export default model<Order>('Order', OrderSchema);
