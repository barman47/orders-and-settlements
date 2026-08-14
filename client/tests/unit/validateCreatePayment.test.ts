import { describe, expect, it } from 'vitest';

import type { CreatePaymentPayload } from '../../src/types';
import { validateCreatePayment } from '../../src/utils/validation/payment';

const buildPayload = (overrides: Partial<CreatePaymentPayload> = {}): CreatePaymentPayload => ({
    orderId: 'order-1',
    amount: 400,
    ...overrides
});

describe('validateCreatePayment', () => {
    it('accepts a well-formed payment', () => {
        expect(validateCreatePayment(buildPayload())).toEqual({ errors: {}, isValid: true });
    });

    it('accepts an optional note', () => {
        expect(validateCreatePayment(buildPayload({ note: 'Bank transfer' })).isValid).toBe(true);
    });

    describe('amount', () => {
        it.each([
            ['zero', 0],
            ['undefined', undefined],
            ['null', null]
        ])('reports it as required when it is %s', (_label, amount) => {
            const { errors, isValid } = validateCreatePayment(
                buildPayload({ amount: amount as unknown as number })
            );

            expect(isValid).toBe(false);
            expect(errors.amount).toBe('Payment amount is required');
        });

        it('rejects a negative amount', () => {
            expect(validateCreatePayment(buildPayload({ amount: -50 })).errors.amount).toBe(
                'Payment amount must be at least 0.01'
            );
        });

        it('rejects a value that is not a number', () => {
            expect(validateCreatePayment(buildPayload({ amount: Number.NaN })).errors.amount).toBe(
                'Invalid payment amount'
            );
        });

        it('rejects a fraction of a penny', () => {
            const { errors, isValid } = validateCreatePayment(buildPayload({ amount: 0.001 }));

            expect(isValid).toBe(false);
            expect(errors.amount).toBe('Payment amount must be at least 0.01');
        });

        it('accepts the smallest amount that can be recorded', () => {
            expect(validateCreatePayment(buildPayload({ amount: 0.01 })).isValid).toBe(true);
        });
    });

    describe('date', () => {
        it.each([
            ['omitted', undefined],
            ['an empty string', '']
        ])('is optional, so %s leaves the API default to apply', (_label, date) => {
            const { errors, isValid } = validateCreatePayment(buildPayload({ date }));

            expect(isValid).toBe(true);
            expect(errors.date).toBeUndefined();
        });

        it('accepts the yyyy-mm-dd a date input produces', () => {
            expect(validateCreatePayment(buildPayload({ date: '2026-08-13' })).isValid).toBe(true);
        });

        it('rejects something that is not a date', () => {
            const { errors, isValid } = validateCreatePayment(buildPayload({ date: 'last thursday' }));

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
                expect(validateCreatePayment(buildPayload({ date: daysFromToday(0) })).isValid).toBe(true);
            });

            it('accepts yesterday', () => {
                expect(validateCreatePayment(buildPayload({ date: daysFromToday(-1) })).isValid).toBe(true);
            });

            it('rejects tomorrow', () => {
                const { errors, isValid } = validateCreatePayment(buildPayload({ date: daysFromToday(1) }));

                expect(isValid).toBe(false);
                expect(errors.date).toBe('Payment date cannot be in the future');
            });
        });
    });

    describe('orderId', () => {
        it('is required', () => {
            const { errors, isValid } = validateCreatePayment(buildPayload({ orderId: '' }));

            expect(isValid).toBe(false);
            expect(errors.orderId).toBe('Order ID is required');
        });
    });
});
