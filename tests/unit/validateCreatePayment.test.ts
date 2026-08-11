import { Types } from 'mongoose';

import { CreatePaymentPayload } from '@app/types';
import { validateCreatePayment } from '@app/utils/validation/payment/create';
import { CreatePaymentOverrides, validCreatePaymentPayload } from '../helpers/factories';

const ORDER_ID = new Types.ObjectId().toString();

const validate = (overrides: CreatePaymentOverrides = {}) =>
    validateCreatePayment(validCreatePaymentPayload(ORDER_ID, overrides));

describe('validateCreatePayment', () => {
    describe('a well-formed payload', () => {
        it('is valid and reports no errors', () => {
            const { errors, isValid } = validate();

            expect(isValid).toBe(true);
            expect(errors).toEqual({});
        });

        it('does not mutate the payload it was given', () => {
            const payload = validCreatePaymentPayload(ORDER_ID);
            const snapshot = JSON.parse(JSON.stringify(payload));

            validateCreatePayment(payload);

            expect(payload).toEqual(snapshot);
        });

        it('accepts a payment with no note', () => {
            const { errors, isValid } = validate({ note: undefined });

            expect(isValid).toBe(true);
            expect(errors).toEqual({});
        });
    });

    describe('orderId', () => {
        it.each([
            ['an empty string', ''],
            ['whitespace only', '   '],
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s', (_label, orderId) => {
            const { errors, isValid } = validate({ orderId });

            expect(isValid).toBe(false);
            expect(errors.orderId).toBe('Order ID is required');
        });

        // Whether the id points at a real order is the controller's business;
        // the validator only checks that one was supplied.
        it('accepts any non-empty string without checking it is an object id', () => {
            const { errors, isValid } = validate({ orderId: 'not-an-object-id' });

            expect(isValid).toBe(true);
            expect(errors.orderId).toBeUndefined();
        });
    });

    describe('amount', () => {
        it.each([
            ['zero', 0],
            ['undefined', undefined],
            ['null', null]
        ])('reports the field as required when it is %s', (_label, amount) => {
            const { errors, isValid } = validate({ amount });

            expect(isValid).toBe(false);
            expect(errors.amount).toBe('Payment amount is required');
        });

        it('rejects a negative amount', () => {
            const { errors, isValid } = validate({ amount: -25 });

            expect(isValid).toBe(false);
            expect(errors.amount).toBe('-25 is not a valid payment amount');
        });

        it('rejects a non-numeric amount', () => {
            const { errors, isValid } = validate({ amount: 'twenty-five' });

            expect(isValid).toBe(false);
            expect(errors.amount).toBe('Invalid payment amount');
        });

        it('accepts a fractional amount', () => {
            const { errors, isValid } = validate({ amount: 19.99 });

            expect(isValid).toBe(true);
            expect(errors.amount).toBeUndefined();
        });
    });

    it('reports every offending field at once when the payload is empty', () => {
        const { errors, isValid } = validateCreatePayment({} as CreatePaymentPayload);

        expect(isValid).toBe(false);
        expect(errors.orderId).toBe('Order ID is required');
        expect(errors.amount).toBe('Payment amount is required');
    });
});
