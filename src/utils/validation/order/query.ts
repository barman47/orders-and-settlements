import isEmpty from '@app/utils/isEmpty';
import { ErrorObject, GetOrdersQuery, ORDER_STATUS_VALUES, OrderStatus } from '@app/types';

export const validateGetOrdersQuery = (query: Record<string, unknown>): ErrorObject<GetOrdersQuery> => {
    const errors = {} as GetOrdersQuery;
    const { status } = query;

    // Absent is the common case — no filter means every order.
    if (!isEmpty(status) && !ORDER_STATUS_VALUES.includes(status as OrderStatus)) {
        errors.status = `${status} is not a supported order status` as OrderStatus;
    }

    return {
        errors,
        isValid: isEmpty(errors)
    };
};
