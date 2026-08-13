import Validator from 'validator';

export default (dueDate: string): boolean =>
    Validator.isISO8601(dueDate, { strict: true }) || Validator.isDate(dueDate);
