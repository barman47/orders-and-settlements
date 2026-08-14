import Validator from 'validator';

import isEmpty from '../../isEmpty';
import asText, { isNotText } from '../../asText';
import type { ErrorObject, LoginPayload } from '../../../types';

export const validateUserLogin = (data: LoginPayload): ErrorObject<LoginPayload> => {
    const loginData = { ...data };
    const errors = {} as LoginPayload;

    loginData.email = !isEmpty(loginData.email) ? asText(loginData.email) : '';
    loginData.password = !isEmpty(loginData.password) ? asText(loginData.password) : '';

    if (!Validator.isEmail(loginData.email.trim())) {
        errors.email = 'Invalid Email Address';
    }
    if (Validator.isEmpty(loginData.email)) {
        errors.email = 'Email Address is required';
    }
    if (isNotText(data.email)) {
        errors.email = 'Email address must be text';
    }

    if (Validator.isEmpty(loginData.password)) {
        errors.password = 'Password is required';
    }
    if (isNotText(data.password)) {
        errors.password = 'Password must be text';
    }

    return {
        errors,
        isValid: isEmpty(errors)
    };
};
