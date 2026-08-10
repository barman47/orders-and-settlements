import Validator from 'validator';
import isEmpty from '@app/utils/isEmpty'
import { ErrorObject, LoginPayload } from '@app/types';

export const validateUserLogin = (data: LoginPayload): ErrorObject<LoginPayload> => {
    const registrationData = { ...data };
    let errors = {} as LoginPayload;

    registrationData.email = !isEmpty(registrationData.email) ?  registrationData.email.toString() : '';
    registrationData.password = !isEmpty(registrationData.password) ?  registrationData.password.toString() : '';

    if (!Validator.isEmail(registrationData.email.trim())) {
        errors.email = 'Invalid Email Address';
    }
    if (Validator.isEmpty(registrationData.email)) {
        errors.email = 'Email Address is required';
    }

    if (Validator.isEmpty(registrationData.password)) {
        errors.password = 'Password is required';
    }
    
    return {
        errors,
        isValid: isEmpty(errors)
    } as ErrorObject<LoginPayload>;
};
