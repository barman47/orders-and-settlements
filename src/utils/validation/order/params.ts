import { Types } from 'mongoose';

import isEmpty from '@app/utils/isEmpty';
import { ErrorObject, OrderIdParams } from '@app/types';

export const validateOrderIdParam = (id: string): ErrorObject<OrderIdParams> => {
    const errors = {} as OrderIdParams;

    if (!Types.ObjectId.isValid(id)) {
        errors.id = 'Invalid order id';
    }

    return {
        errors,
        isValid: isEmpty(errors)
    };
};
