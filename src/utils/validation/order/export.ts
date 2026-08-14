import isEmpty from '@app/utils/isEmpty';
import isValidDate from '@app/utils/isValidDate';
import { ErrorObject, ExportOrdersQuery } from '@app/types';

export const validateExportOrdersQuery = (query: Record<string, unknown>): ErrorObject<ExportOrdersQuery> => {
    const errors: ExportOrdersQuery = {};
    const from = isEmpty(query.from) ? '' : String(query.from);
    const to = isEmpty(query.to) ? '' : String(query.to);

    if (!from) {
        errors.from = 'A start date is required';
    } else if (!isValidDate(from)) {
        errors.from = 'Invalid start date';
    }

    if (!to) {
        errors.to = 'An end date is required';
    } else if (!isValidDate(to)) {
        errors.to = 'Invalid end date';
    }

    if (!errors.from && !errors.to && new Date(from).getTime() > new Date(to).getTime()) {
        errors.to = 'The end date cannot be before the start date';
    }

    return {
        errors,
        isValid: isEmpty(errors)
    };
};
