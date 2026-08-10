import Validator from 'validator';
import isEmpty from '@app/utils/isEmpty'
import { ErrorObject, RegisterUserPayload } from '@app/types';
import { MINIMUM_PASSWORD_LENGTH } from '@app/utils/constants';


export const validateRegisterUser = (data: RegisterUserPayload): ErrorObject<RegisterUserPayload> => {
    const registrationData = { ...data };
    let errors = {} as RegisterUserPayload;

    registrationData.email = !isEmpty(registrationData.email) ?  registrationData.email.toString() : '';
    registrationData.password = !isEmpty(registrationData.password) ?  registrationData.password.toString() : '';
    registrationData.confirmPassword = !isEmpty(registrationData.confirmPassword) ?  registrationData.confirmPassword.toString() : '';

    if (!Validator.isEmail(registrationData.email.trim())) {
        errors.email = 'Invalid Email Address';
    }
    if (Validator.isEmpty(registrationData.email)) {
        errors.email = 'Email Address is required';
    }

    if (!Validator.isLength(registrationData.password, { min: MINIMUM_PASSWORD_LENGTH })) {
        errors.password = 'Password must be at least 8 characters long';
    }
    if (Validator.isEmpty(registrationData.password)) {
        errors.password = 'Password is required';
    }

    if (registrationData.confirmPassword !== registrationData.password) {
        errors.confirmPassword = 'Passwords do not match';
    }
    if (Validator.isEmpty(registrationData.confirmPassword)) {
        errors.confirmPassword = 'Confirm your password';
    }
    
    return {
        errors,
        isValid: isEmpty(errors)
    } as ErrorObject<RegisterUserPayload>;
};
