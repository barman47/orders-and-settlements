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
            expect(errors.amount).toBe('Payment amount must be at least 0.01');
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

    describe('date', () => {
        it.each([
            ['omitted', undefined],
            ['an empty string', ''],
            ['null', null]
        ])('is optional, so %s leaves the schema default to apply', (_label, date) => {
            const { errors, isValid } = validate({ date });

            expect(isValid).toBe(true);
            expect(errors.date).toBeUndefined();
        });

        it('accepts the yyyy-mm-dd a date input produces', () => {
            expect(validate({ date: '2026-08-13' }).isValid).toBe(true);
        });

        it('accepts a full ISO timestamp', () => {
            expect(validate({ date: '2026-08-13T09:30:00.000Z' }).isValid).toBe(true);
        });

        it('rejects something that is not a date', () => {
            const { errors, isValid } = validate({ date: 'last thursday' });

            expect(isValid).toBe(false);
            expect(errors.date).toBe('Invalid payment date');
        });

        describe('a date that has not happened yet', () => {
            // Relative to now, so the suite cannot rot into the past.
            const daysFromToday = (days: number) => {
                const date = new Date();
                date.setUTCDate(date.getUTCDate() + days);
                return date.toISOString().slice(0, 10);
            };

            it('accepts today', () => {
                expect(validate({ date: daysFromToday(0) }).isValid).toBe(true);
            });

            it('accepts yesterday', () => {
                expect(validate({ date: daysFromToday(-1) }).isValid).toBe(true);
            });

            it('rejects tomorrow', () => {
                const { errors, isValid } = validate({ date: daysFromToday(1) });

                expect(isValid).toBe(false);
                expect(errors.date).toBe('Payment date cannot be in the future');
            });

            it('rejects a date well into the future', () => {
                expect(validate({ date: daysFromToday(365) }).errors.date).toBe(
                    'Payment date cannot be in the future'
                );
            });

            it('accepts a timestamp later today, which is still the current day', () => {
                const endOfToday = new Date();
                endOfToday.setUTCHours(23, 59, 0, 0);

                expect(validate({ date: endOfToday.toISOString() }).isValid).toBe(true);
            });
        });
    });

    it('reports every offending field at once when the payload is empty', () => {
        const { errors, isValid } = validateCreatePayment({} as CreatePaymentPayload);

        expect(isValid).toBe(false);
        expect(errors.orderId).toBe('Order ID is required');
        expect(errors.amount).toBe('Payment amount is required');
    });
});
