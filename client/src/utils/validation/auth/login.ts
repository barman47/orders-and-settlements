import Validator from 'validator';

import isEmpty from '../../isEmpty';
import type { ErrorObject, LoginPayload } from '../../../types';

export const validateUserLogin = (data: LoginPayload): ErrorObject<LoginPayload> => {
    const loginData = { ...data };
    const errors = {} as LoginPayload;

    loginData.email = !isEmpty(loginData.email) ? loginData.email.toString() : '';
    loginData.password = !isEmpty(loginData.password) ? loginData.password.toString() : '';

    if (!Validator.isEmail(loginData.email.trim())) {
        errors.email = 'Invalid Email Address';
    }
    if (Validator.isEmpty(loginData.email)) {
        errors.email = 'Email Address is required';
    }

    // Deliberately no length rule here — login checks presence only, so an old
    // password that predates a rule change can still sign in.
    if (Validator.isEmpty(loginData.password)) {
        errors.password = 'Password is required';
    }

    return {
        errors,
        isValid: isEmpty(errors)
    };
};
