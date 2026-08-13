import { describe, expect, it } from 'vitest';

import type { CreateOrderPayload } from '../../src/types';
import { getTotals } from '../../src/utils/orderTotals';
import { validateCreateOrder } from '../../src/utils/validation/order';

const buildPayload = (overrides: Partial<CreateOrderPayload> = {}): CreateOrderPayload => ({
    customer: 'Acme Ltd',
    dueDate: '2026-08-19',
    lineItems: [{ description: 'Widget', quantity: 2, unitPrice: 500 }],
    ...overrides
});

describe('validateCreateOrder', () => {
    it('accepts a well-formed order', () => {
        expect(validateCreateOrder(buildPayload())).toEqual({ errors: {}, isValid: true });
    });

    describe('customer', () => {
        it('is required', () => {
            const { errors, isValid } = validateCreateOrder(buildPayload({ customer: '   ' }));

            expect(errors.customer).toBe('Order customer is required');
            expect(isValid).toBe(false);
        });
    });

    describe('due date', () => {
        it('is required', () => {
            expect(validateCreateOrder(buildPayload({ dueDate: '' })).errors.dueDate).toBe(
                'Order due date is required'
            );
        });

        it('rejects something that is not a date', () => {
            expect(validateCreateOrder(buildPayload({ dueDate: 'next tuesday' })).errors.dueDate).toBe(
                'Invalid due date'
            );
        });

        it('accepts the yyyy-mm-dd a date input produces', () => {
            expect(validateCreateOrder(buildPayload({ dueDate: '2026-12-01' })).isValid).toBe(true);
        });

        it('accepts a due date in the past, which the API also allows', () => {
            expect(validateCreateOrder(buildPayload({ dueDate: '2020-01-01' })).isValid).toBe(true);
        });
    });

    describe('line items', () => {
        it('requires at least one', () => {
            const { errors, isValid } = validateCreateOrder(buildPayload({ lineItems: [] }));

            expect(isValid).toBe(false);
            expect(errors.lineItems).toEqual([
                {
                    description: 'Line item description is required',
                    quantity: 'Quantity is required',
                    unitPrice: 'Unit price is required'
                }
            ]);
        });

        it('reports an empty row as three missing fields', () => {
            const { errors } = validateCreateOrder(
                buildPayload({ lineItems: [{ description: '', quantity: 0, unitPrice: 0 }] })
            );

            expect(errors.lineItems?.[0]).toEqual({
                description: 'Line item description is required',
                quantity: 'Quantity is required',
                unitPrice: 'Unit price is required'
            });
        });

        it('rejects negative amounts', () => {
            const { errors } = validateCreateOrder(
                buildPayload({ lineItems: [{ description: 'Widget', quantity: -1, unitPrice: -5 }] })
            );

            expect(errors.lineItems?.[0]).toEqual({
                quantity: 'Quantity must be at least 1',
                unitPrice: '-5 is invalid'
            });
        });

        it('rejects a value that is not a number at all', () => {
            const { errors } = validateCreateOrder(
                buildPayload({ lineItems: [{ description: 'Widget', quantity: Number.NaN, unitPrice: 10 }] })
            );

            expect(errors.lineItems?.[0].quantity).toBe('Invalid quantity');
        });

        it('pins the error to the offending row and leaves the others clean', () => {
            const { errors } = validateCreateOrder(
                buildPayload({
                    lineItems: [
                        { description: 'Good', quantity: 1, unitPrice: 10 },
                        { description: '', quantity: 1, unitPrice: 10 }
                    ]
                })
            );

            expect(errors.lineItems?.[0]).toEqual({});
            expect(errors.lineItems?.[1]).toEqual({ description: 'Line item description is required' });
        });

        it('rejects a fraction of a line item', () => {
            const { errors, isValid } = validateCreateOrder(
                buildPayload({ lineItems: [{ description: 'Hours', quantity: 0.5, unitPrice: 100 }] })
            );

            expect(isValid).toBe(false);
            expect(errors.lineItems?.[0].quantity).toBe('Quantity must be at least 1');
        });

        it('accepts the minimum quantity', () => {
            expect(
                validateCreateOrder(
                    buildPayload({ lineItems: [{ description: 'Widget', quantity: 1, unitPrice: 100 }] })
                ).isValid
            ).toBe(true);
        });
    });
});

describe('getTotals', () => {
    it('sums quantity times unit price across the lines', () => {
        expect(
            getTotals([
                { description: 'Widget', quantity: 2, unitPrice: 500 },
                { description: 'Consulting', quantity: 3, unitPrice: 150 }
            ])
        ).toEqual({ subTotal: 1450, total: 1450 });
    });

    it('reports the total as the subtotal, there being no tax or discount', () => {
        const { subTotal, total } = getTotals([{ description: 'Widget', quantity: 2, unitPrice: 500 }]);

        expect(total).toBe(subTotal);
    });

    it('is zero with no lines', () => {
        expect(getTotals([])).toEqual({ subTotal: 0, total: 0 });
    });
});
