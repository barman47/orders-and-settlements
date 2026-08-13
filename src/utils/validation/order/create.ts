import Validator from 'validator';
import isEmpty from '@app/utils/isEmpty'
import { CreateOrderPayload, ErrorObject, CreateLineItemPayload, UpdateOrderPayload } from '@app/types';
import isValidDate from '@app/utils/isValidDate';
import { MINIMUM_LINE_ITEM_QUANTITY } from '@app/utils/constants';

const missingLineItem = (): CreateLineItemPayload => ({
    description: 'Line item description is required',
    quantity: 'Quantity is required' as unknown as number,
    unitPrice: 'Unit price is required' as unknown as number
});

const validateLineItems = (lineItems: CreateLineItemPayload[]): ErrorObject<CreateLineItemPayload[]> => {
    // A client can send anything, so a non-array is reported as a missing line
    // item rather than being allowed to reach .map below.
    if (!Array.isArray(lineItems) || isEmpty(lineItems)) {
        return {
            errors: [missingLineItem()],
            isValid: false
        };
    }

    const errors = lineItems.map(lineItem => {
        if(isEmpty(lineItem)) {
            return missingLineItem();
        }

        const lineItemData = { ...lineItem };
        const lineItemError = {} as CreateLineItemPayload;

        lineItemData.description = !isEmpty(lineItemData.description) ? lineItemData.description : '';
        lineItemData.unitPrice = !isEmpty(lineItemData.unitPrice) ?  lineItemData.unitPrice : 0;
        lineItemData.quantity = !isEmpty(lineItemData.quantity) ? lineItemData.quantity : 0;

        if (Validator.isEmpty(lineItemData.description)) {
            lineItemError.description = 'Line item description is required';
        }

        if (isNaN(lineItemData.unitPrice)) {
            lineItemError.unitPrice = 'Invalid unit price' as unknown as number;
        } else if (lineItemData.unitPrice <= 0) {
            lineItemError.unitPrice = `${lineItemData.unitPrice} is invalid` as unknown as number;
        }
        if (lineItemData.unitPrice === 0) {
            lineItemError.unitPrice = 'Unit price is required' as unknown as number;;
        }
        
        if (isNaN(lineItemData.quantity)) {
            lineItemError.quantity = 'Invalid quantity' as unknown as number;
        } else if (lineItemData.quantity < MINIMUM_LINE_ITEM_QUANTITY) {
            lineItemError.quantity = `Quantity must be at least ${MINIMUM_LINE_ITEM_QUANTITY}` as unknown as number;
        }
        if (lineItemData.quantity === 0) {
            lineItemError.quantity = 'Quantity is required' as unknown as number;
        }

        return lineItemError;
    });

    return {
        errors,
        isValid: !errors.some((error) => !isEmpty(Object.keys(error)))
    };
};

// `user` is never validated here — it is taken from the JWT, not the body — so
// the update payload, which has no `user`, reuses these same field checks.
export const validateCreateOrder = (data: CreateOrderPayload | UpdateOrderPayload): ErrorObject<CreateOrderPayload> => {
    const orderData = { ...data };
    const errors = {} as CreateOrderPayload;

    orderData.customer = !isEmpty(orderData.customer) ?  orderData.customer.toString() : '';
    orderData.dueDate = !isEmpty(orderData.dueDate) ?  orderData.dueDate as unknown as Date : '' as unknown as Date;
    orderData.lineItems = !isEmpty(orderData.lineItems) ? orderData.lineItems : [];

    if (Validator.isEmpty(orderData.customer)) {
        errors.customer = 'Order customer is required';
    }

    if (Validator.isEmpty(orderData.dueDate.toString())) {
        errors.dueDate = 'Order due date is required' as unknown as Date;
    } else if (!isValidDate(orderData.dueDate.toString())) {
        errors.dueDate = 'Invalid due date' as unknown as Date;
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
