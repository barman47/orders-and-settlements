import { UpdateOrderPayload } from '@app/types';
import { validateUpdateOrder } from '@app/utils/validation/order/update';
import { UpdateOrderOverrides, validLineItemPayload, validUpdateOrderPayload } from '../helpers/factories';

const validate = (overrides: UpdateOrderOverrides = {}) =>
    validateUpdateOrder(validUpdateOrderPayload(overrides));

const SERVER_OWNED_FIELDS = ['_id', 'status', 'subTotal', 'total', 'user'] as const;

describe('validateUpdateOrder', () => {
    describe('a well-formed payload', () => {
        it('is valid and reports no errors', () => {
            const { errors, isValid } = validate();

            expect(isValid).toBe(true);
            expect(errors).toEqual({});
        });

        it('does not mutate the payload it was given', () => {
            const payload = validUpdateOrderPayload();
            const snapshot = JSON.parse(JSON.stringify(payload));

            validateUpdateOrder(payload);

            expect(payload).toEqual(snapshot);
        });
    });

    // The field rules themselves are covered by validateCreateOrder.test.ts;
    // these only prove the update validator still applies them.
    describe('the shared field rules', () => {
        it.each([
            ['customer', { customer: '' }, 'Order customer is required'],
            ['dueDate', { dueDate: '' }, 'Order due date is required']
        ])('still reports a missing %s', (field, overrides, expected) => {
            const { errors, isValid } = validate(overrides);

            expect(isValid).toBe(false);
            expect(errors[field as keyof typeof errors]).toBe(expected);
        });

        it('still reports line item errors positionally', () => {
            const { errors, isValid } = validate({
                lineItems: [validLineItemPayload(), validLineItemPayload({ quantity: 0 })]
            });

            expect(isValid).toBe(false);
            expect(errors.lineItems).toEqual([{}, { quantity: 'Quantity is required' }]);
        });
    });

    describe('fields the server owns', () => {
        it.each(SERVER_OWNED_FIELDS)('rejects a payload carrying %s', (field) => {
            const { errors, isValid } = validate({ [field]: 'anything' });

            expect(isValid).toBe(false);
            expect(errors[field]).toBe(`Order ${field} cannot be updated`);
        });

        it('reports every one of them at once', () => {
            const { errors, isValid } = validate(
                Object.fromEntries(SERVER_OWNED_FIELDS.map((field) => [field, 'anything']))
            );

            expect(isValid).toBe(false);
            SERVER_OWNED_FIELDS.forEach((field) => {
                expect(errors[field]).toBe(`Order ${field} cannot be updated`);
            });
        });

        // Presence of the key is what is rejected, not its value — a client that
        // round-trips a fetched order is told so rather than having the field
        // quietly dropped.
        it.each([
            ['undefined', undefined],
            ['null', null],
            ['an empty string', '']
        ])('rejects status even when it is %s', (_label, status) => {
            const { errors, isValid } = validate({ status });

            expect(isValid).toBe(false);
            expect(errors.status).toBe('Order status cannot be updated');
        });

        it('leaves the client-updatable fields alone', () => {
            const { errors } = validate({ status: 'paid' });

            expect(errors.customer).toBeUndefined();
            expect(errors.dueDate).toBeUndefined();
            expect(errors.lineItems).toBeUndefined();
        });
    });

    it('reports field errors and server-owned fields together', () => {
        const { errors, isValid } = validate({ customer: '', status: 'paid' });

        expect(isValid).toBe(false);
        expect(errors.customer).toBe('Order customer is required');
        expect(errors.status).toBe('Order status cannot be updated');
    });

    it('reports every offending field at once when the payload is empty', () => {
        const { errors, isValid } = validateUpdateOrder({} as UpdateOrderPayload);

        expect(isValid).toBe(false);
        expect(errors.customer).toBe('Order customer is required');
        expect(errors.dueDate).toBe('Order due date is required');
        expect(errors.lineItems).toHaveLength(1);
    });

    // A client can send anything, so the `in` checks must not be reached with a
    // body that is not an object.
    it.each([
        ['a string', 'not an object'],
        ['a number', 42],
        ['null', null],
        ['undefined', undefined]
    ])('reports %s as invalid rather than throwing', (_label, data) => {
        expect(() => validateUpdateOrder(data as unknown as UpdateOrderPayload)).not.toThrow();
        expect(validateUpdateOrder(data as unknown as UpdateOrderPayload).isValid).toBe(false);
    });
});
