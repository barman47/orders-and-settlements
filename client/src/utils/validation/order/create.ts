import Validator from 'validator';

import isEmpty from '../../isEmpty';
import isValidDate from '../../isValidDate';
import { MINIMUM_LINE_ITEM_QUANTITY } from '../../constants';
import type {
    CreateLineItemPayload,
    CreateOrderErrors,
    CreateOrderPayload,
    ErrorObject,
    LineItemErrors
} from '../../../types';

const missingLineItem = (): LineItemErrors => ({
    description: 'Line item description is required',
    quantity: 'Quantity is required',
    unitPrice: 'Unit price is required'
});

const validateLineItems = (lineItems: CreateLineItemPayload[]): ErrorObject<LineItemErrors[]> => {
    if (!Array.isArray(lineItems) || isEmpty(lineItems)) {
        return { errors: [missingLineItem()], isValid: false };
    }

    const errors = lineItems.map((lineItem) => {
        if (isEmpty(lineItem)) {
            return missingLineItem();
        }

        const lineItemData = { ...lineItem };
        const lineItemError: LineItemErrors = {};

        lineItemData.description = !isEmpty(lineItemData.description) ? lineItemData.description : '';
        lineItemData.unitPrice = !isEmpty(lineItemData.unitPrice) ? lineItemData.unitPrice : 0;
        lineItemData.quantity = !isEmpty(lineItemData.quantity) ? lineItemData.quantity : 0;

        if (Validator.isEmpty(lineItemData.description)) {
            lineItemError.description = 'Line item description is required';
        }

        if (isNaN(lineItemData.unitPrice)) {
            lineItemError.unitPrice = 'Invalid unit price';
        } else if (lineItemData.unitPrice <= 0) {
            lineItemError.unitPrice = `${lineItemData.unitPrice} is invalid`;
        }
        if (lineItemData.unitPrice === 0) {
            lineItemError.unitPrice = 'Unit price is required';
        }

        if (isNaN(lineItemData.quantity)) {
            lineItemError.quantity = 'Invalid quantity';
        } else if (lineItemData.quantity < MINIMUM_LINE_ITEM_QUANTITY) {
            lineItemError.quantity = `Quantity must be at least ${MINIMUM_LINE_ITEM_QUANTITY}`;
        }
        if (lineItemData.quantity === 0) {
            lineItemError.quantity = 'Quantity is required';
        }

        return lineItemError;
    });

    return {
        errors,
        isValid: !errors.some((error) => !isEmpty(Object.keys(error)))
    };
};

export const validateCreateOrder = (data: CreateOrderPayload): ErrorObject<CreateOrderErrors> => {
    const orderData = { ...data };
    const errors: CreateOrderErrors = {};

    orderData.customer = !isEmpty(orderData.customer) ? orderData.customer.toString() : '';
    orderData.dueDate = !isEmpty(orderData.dueDate) ? orderData.dueDate : '';
    orderData.lineItems = !isEmpty(orderData.lineItems) ? orderData.lineItems : [];

    if (Validator.isEmpty(orderData.customer)) {
        errors.customer = 'Order customer is required';
    }

    if (Validator.isEmpty(orderData.dueDate.toString())) {
        errors.dueDate = 'Order due date is required';
    } else if (!isValidDate(orderData.dueDate.toString())) {
        errors.dueDate = 'Invalid due date';
    }

    const { errors: lineItemErrors, isValid } = validateLineItems(orderData.lineItems);
    if (!isValid) {
        errors.lineItems = lineItemErrors;
    }

    return {
        errors,
        isValid: isEmpty(errors)
    };
};
