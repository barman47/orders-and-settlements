import Validator from 'validator';

import isEmpty from '../../isEmpty';
import isValidDate from '../../isValidDate';
import isFutureDate from '../../isFutureDate';
import type { CreatePaymentErrors, CreatePaymentPayload, ErrorObject } from '../../../types';

export const validateCreatePayment = (data: CreatePaymentPayload): ErrorObject<CreatePaymentErrors> => {
    const paymentData = { ...data };
    const errors: CreatePaymentErrors = {};

    paymentData.amount = !isEmpty(paymentData.amount) ? paymentData.amount : 0;
    paymentData.orderId = !isEmpty(paymentData.orderId) ? paymentData.orderId : '';

    if (Validator.isEmpty(paymentData.orderId)) {
        errors.orderId = 'Order ID is required';
    }

    if (isNaN(paymentData.amount)) {
        errors.amount = 'Invalid payment amount';
    } else if (paymentData.amount <= 0) {
        errors.amount = `${paymentData.amount} is not a valid payment amount`;
    }
    if (paymentData.amount === 0) {
        errors.amount = 'Payment amount is required';
    }

    if (!isEmpty(paymentData.date)) {
        if (!isValidDate(paymentData.date!)) {
            errors.date = 'Invalid payment date';
        } else if (isFutureDate(paymentData.date!)) {
            errors.date = 'Payment date cannot be in the future';
        }
    }

    return {
        errors,
        isValid: isEmpty(errors)
    };
};
