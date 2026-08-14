import Validator from 'validator';
import isEmpty from '@app/utils/isEmpty'
import asText, { isNotText } from '@app/utils/asText';
import { ErrorObject, RegisterUserPayload } from '@app/types';
import { MINIMUM_PASSWORD_LENGTH } from '@app/utils/constants';


export const validateRegisterUser = (data: RegisterUserPayload): ErrorObject<RegisterUserPayload> => {
    const registrationData = { ...data };
    const errors = {} as RegisterUserPayload;

    // Non-strings become '' and are reported as missing, rather than being
    // coerced into something that passes.
    registrationData.email = !isEmpty(registrationData.email) ? asText(registrationData.email) : '';
    registrationData.password = !isEmpty(registrationData.password) ? asText(registrationData.password) : '';
    registrationData.confirmPassword = !isEmpty(registrationData.confirmPassword) ? asText(registrationData.confirmPassword) : '';

    if (!Validator.isEmail(registrationData.email.trim())) {
        errors.email = 'Invalid Email Address';
    }
    if (Validator.isEmpty(registrationData.email)) {
        errors.email = 'Email Address is required';
    }
    if (isNotText(data.email)) {
        errors.email = 'Email address must be text';
    }

    if (!Validator.isLength(registrationData.password, { min: MINIMUM_PASSWORD_LENGTH })) {
        errors.password = 'Password must be at least 8 characters long';
    }
    if (Validator.isEmpty(registrationData.password)) {
        errors.password = 'Password is required';
    }
    if (isNotText(data.password)) {
        errors.password = 'Password must be text';
    }

    if (registrationData.confirmPassword !== registrationData.password) {
        errors.confirmPassword = 'Passwords do not match';
    }
    if (Validator.isEmpty(registrationData.confirmPassword)) {
        errors.confirmPassword = 'Confirm your password';
    }
    if (isNotText(data.confirmPassword)) {
        errors.confirmPassword = 'Password must be text';
    }

    return {
        errors,
        isValid: isEmpty(errors)
    };
};
