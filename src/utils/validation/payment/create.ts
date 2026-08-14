import Validator from 'validator';
import isEmpty from '@app/utils/isEmpty'
import isValidDate from '@app/utils/isValidDate';
import isFutureDate from '@app/utils/isFutureDate';
import { CreatePaymentPayload, ErrorObject } from '@app/types';
import { MINIMUM_PAYMENT_AMOUNT } from '@app/utils/constants';

export const validateCreatePayment = (data: CreatePaymentPayload): ErrorObject<CreatePaymentPayload> => {
    const paymentData = { ...data };
    const errors = {} as CreatePaymentPayload;

    paymentData.amount = !isEmpty(paymentData.amount) ? paymentData.amount : 0;
    paymentData.orderId = !isEmpty(paymentData.orderId) ? paymentData.orderId : '';

    if (Validator.isEmpty(paymentData.orderId)) {
        errors.orderId = 'Order ID is required';
    }

    if (isNaN(paymentData.amount)) {
        errors.amount = 'Invalid payment amount' as unknown as number;
    } else if (paymentData.amount < MINIMUM_PAYMENT_AMOUNT) {
        errors.amount = `Payment amount must be at least ${MINIMUM_PAYMENT_AMOUNT}` as unknown as number;
    }
    if (paymentData.amount === 0) {
        errors.amount = 'Payment amount is required' as unknown as number;;
    }

    if (!isEmpty(paymentData.date)) {
        if (!isValidDate(paymentData.date!.toString())) {
            errors.date = 'Invalid payment date' as unknown as Date;
        } else if (isFutureDate(paymentData.date!.toString())) {
            errors.date = 'Payment date cannot be in the future' as unknown as Date;
        }
    }

    return {
        errors,
        isValid: isEmpty(errors)
    };
};
