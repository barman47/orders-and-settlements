import { CreateLineItemPayload, CreateOrderPayload } from '@app/types';
import { validateCreateOrder } from '@app/utils/validation/order/create';
import { CreateOrderOverrides, validCreateOrderPayload, validLineItemPayload } from '../helpers/factories';

const validate = (overrides: CreateOrderOverrides = {}) =>
    validateCreateOrder(validCreateOrderPayload(overrides));

const validateLineItem = (overrides: Partial<Record<keyof CreateLineItemPayload, unknown>> = {}) => {
    const { errors, isValid } = validate({ lineItems: [validLineItemPayload(overrides)] });
    return { error: (errors.lineItems ?? [])[0] ?? {}, isValid };
};

describe('validateCreateOrder', () => {
    describe('a well-formed payload', () => {
        it('is valid and reports no errors', () => {
            const { errors, isValid } = validate();

            expect(isValid).toBe(true);
            expect(errors).toEqual({});
        });

        it('does not mutate the payload it was given', () => {
            const payload = validCreateOrderPayload();
            const snapshot = JSON.parse(JSON.stringify(payload));

            validateCreateOrder(payload);

            expect(payload).toEqual(snapshot);
        });
    });

    describe('customer', () => {
        it.each([
            ['an empty string', ''],
            ['whitespace only', '   '],
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s', (_label, customer) => {
            const { errors, isValid } = validate({ customer });

            expect(isValid).toBe(false);
            expect(errors.customer).toBe('Order customer is required');
        });
    });

    describe('dueDate', () => {
        it.each([
            ['an empty string', ''],
            ['whitespace only', '   '],
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s', (_label, dueDate) => {
            const { errors, isValid } = validate({ dueDate });

            expect(isValid).toBe(false);
            expect(errors.dueDate).toBe('Order due date is required');
        });

        it.each([
            ['an ISO timestamp', '2026-09-01T00:00:00.000Z'],
            ['a calendar date', '2026-09-01'],
            ['a slash-separated date', '2026/09/01']
        ])('accepts %s', (_label, dueDate) => {
            const { errors, isValid } = validate({ dueDate });

            expect(errors.dueDate).toBeUndefined();
            expect(isValid).toBe(true);
        });

        it('rejects a value that is not a date at all', () => {
            const { errors, isValid } = validate({ dueDate: 'not-a-date' });

            expect(isValid).toBe(false);
            expect(errors.dueDate).toBeDefined();
        });
    });

    describe('lineItems', () => {
        it.each([
            ['an empty array', []],
            ['undefined', undefined],
            ['null', null]
        ])('reports every line item field as required when lineItems is %s', (_label, lineItems) => {
            const { errors, isValid } = validate({ lineItems });

            expect(isValid).toBe(false);
            expect(errors.lineItems).toEqual([
                {
                    description: 'Line item description is required',
                    quantity: 'Quantity is required',
                    unitPrice: 'Unit price is required'
                }
            ]);
        });

        it('reports an empty line item object as entirely missing', () => {
            const { errors, isValid } = validate({ lineItems: [{}] });

            expect(isValid).toBe(false);
            expect(errors.lineItems).toEqual([
                {
                    description: 'Line item description is required',
                    quantity: 'Quantity is required',
                    unitPrice: 'Unit price is required'
                }
            ]);
        });

        it('keeps errors positional so the client can map them back to a row', () => {
            const { errors, isValid } = validate({
                lineItems: [
                    validLineItemPayload(),
                    validLineItemPayload({ quantity: 0 }),
                    validLineItemPayload()
                ]
            });

            expect(isValid).toBe(false);
            expect(errors.lineItems).toEqual([{}, { quantity: 'Quantity is required' }, {}]);
        });

        it.each([
            ['a string', 'Widget'],
            ['a number', 42],
            ['an object', { description: 'Widget', quantity: 1, unitPrice: 5 }]
        ])('reports %s as a missing line item rather than throwing', (_label, lineItems) => {
            expect(() => validate({ lineItems })).not.toThrow();

            const { errors, isValid } = validate({ lineItems });

            expect(isValid).toBe(false);
            expect(errors.lineItems).toEqual([
                {
                    description: 'Line item description is required',
                    quantity: 'Quantity is required',
                    unitPrice: 'Unit price is required'
                }
            ]);
        });
    });

    describe('line item description', () => {
        it.each([
            ['an empty string', ''],
            ['whitespace only', '   ']
        ])('reports the field as required when it is %s', (_label, description) => {
            const { error, isValid } = validateLineItem({ description });

            expect(isValid).toBe(false);
            expect(error.description).toBe('Line item description is required');
        });

        it.each([
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s rather than throwing', (_label, description) => {
            expect(() => validateLineItem({ description })).not.toThrow();
            expect(validateLineItem({ description }).error.description).toBe(
                'Line item description is required'
            );
        });
    });

    describe('line item quantity', () => {
        it.each([
            ['zero', 0],
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s', (_label, quantity) => {
            const { error, isValid } = validateLineItem({ quantity });

            expect(isValid).toBe(false);
            expect(error.quantity).toBe('Quantity is required');
        });

        it('rejects a negative quantity', () => {
            const { error, isValid } = validateLineItem({ quantity: -1 });

            expect(isValid).toBe(false);
            expect(error.quantity).toBe('Quantity must be at least 1');
        });

        it('rejects a fraction of a line item', () => {
            const { error, isValid } = validateLineItem({ quantity: 0.5 });

            expect(isValid).toBe(false);
            expect(error.quantity).toBe('Quantity must be at least 1');
        });

        it('accepts the minimum', () => {
            expect(validateLineItem({ quantity: 1 }).isValid).toBe(true);
        });

        it('rejects a non-numeric quantity', () => {
            const { error, isValid } = validateLineItem({ quantity: 'two' });

            expect(isValid).toBe(false);
            expect(error.quantity).toBe('Invalid quantity');
        });
    });

    describe('line item unitPrice', () => {
        it.each([
            ['zero', 0],
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s', (_label, unitPrice) => {
            const { error, isValid } = validateLineItem({ unitPrice });

            expect(isValid).toBe(false);
            expect(error.unitPrice).toBe('Unit price is required');
        });

        it('rejects a negative unit price', () => {
            const { error, isValid } = validateLineItem({ unitPrice: -5 });

            expect(isValid).toBe(false);
            expect(error.unitPrice).toBe('-5 is invalid');
        });

        it('rejects a non-numeric unit price', () => {
            const { error, isValid } = validateLineItem({ unitPrice: 'fifty' });

            expect(isValid).toBe(false);
            expect(error.unitPrice).toBe('Invalid unit price');
        });
    });

    it('reports every offending field at once when the payload is empty', () => {
        const { errors, isValid } = validateCreateOrder({} as CreateOrderPayload);

        expect(isValid).toBe(false);
        expect(errors.customer).toBe('Order customer is required');
        expect(errors.dueDate).toBe('Order due date is required');
        expect(errors.lineItems).toHaveLength(1);
    });
});
