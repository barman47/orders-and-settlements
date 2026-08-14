import isEmpty from '@app/utils/isEmpty';
import { ErrorObject, GetOrdersQuery, ORDER_STATUS_VALUES, OrderStatus } from '@app/types';
import { MAX_ORDERS_LIMIT } from '@app/utils/constants';

/** Query values arrive as strings; a whole number or nothing is what is wanted. */
const asWholeNumber = (value: unknown): number | undefined => {
    const parsed = Number(value);

    return Number.isInteger(parsed) ? parsed : undefined;
};

export const validateGetOrdersQuery = (query: Record<string, unknown>): ErrorObject<GetOrdersQuery> => {
    const errors = {} as GetOrdersQuery;
    const { status, page, limit } = query;

    // Absent is the common case — no filter means every order.
    if (!isEmpty(status) && !ORDER_STATUS_VALUES.includes(status as OrderStatus)) {
        errors.status = `${status} is not a supported order status` as OrderStatus;
    }

    if (!isEmpty(page)) {
        const parsedPage = asWholeNumber(page);

        if (parsedPage === undefined || parsedPage < 1) {
            errors.page = 'Page must be a whole number of at least 1' as unknown as number;
        }
    }

    if (!isEmpty(limit)) {
        const parsedLimit = asWholeNumber(limit);

        if (parsedLimit === undefined || parsedLimit < 1 || parsedLimit > MAX_ORDERS_LIMIT) {
            errors.limit = `Limit must be a whole number between 1 and ${MAX_ORDERS_LIMIT}` as unknown as number;
        }
    }

    return {
        errors,
        isValid: isEmpty(errors)
    };
};
