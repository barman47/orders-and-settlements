import { Types } from 'mongoose';

import { paymentService } from '@app/services/api/payment.service';
import { Payment, PaymentStatus } from '@app/types';

const payments = (...amounts: number[]): Payment[] =>
    amounts.map((amount) => ({
        _id: new Types.ObjectId(),
        amount,
        date: new Date(),
        status: PaymentStatus.Paid,
        orderId: 'order-1'
    }));

describe('paymentService.getTotalPayments', () => {
    it('returns zero when nothing has been paid', () => {
        expect(paymentService.getTotalPayments([])).toBe(0);
    });

    it('returns the amount of a single payment', () => {
        expect(paymentService.getTotalPayments(payments(25))).toBe(25);
    });

    it('sums every payment', () => {
        expect(paymentService.getTotalPayments(payments(25, 50, 10))).toBe(85);
    });

    it('handles fractional amounts', () => {
        expect(paymentService.getTotalPayments(payments(19.99, 5.01))).toBeCloseTo(25, 10);
    });

    it('does not mutate the payments it was given', () => {
        const paid = payments(25, 50);
        const snapshot = JSON.parse(JSON.stringify(paid));

        paymentService.getTotalPayments(paid);

        expect(JSON.parse(JSON.stringify(paid))).toEqual(snapshot);
    });
});

describe('paymentService.getOrderBalance', () => {
    it('returns the full total when nothing has been paid', () => {
        expect(paymentService.getOrderBalance(125, [])).toBe(125);
    });

    it('subtracts a single payment from the total', () => {
        expect(paymentService.getOrderBalance(125, payments(25))).toBe(100);
    });

    it('subtracts every payment from the total', () => {
        expect(paymentService.getOrderBalance(125, payments(25, 50, 10))).toBe(40);
    });

    it('returns zero once the order is settled exactly', () => {
        expect(paymentService.getOrderBalance(125, payments(100, 25))).toBe(0);
    });

    // makePayment guards against over-payment before this is reached, so a
    // negative balance here only says the arithmetic is not clamped.
    it('goes negative when the payments exceed the total', () => {
        expect(paymentService.getOrderBalance(125, payments(200))).toBe(-75);
    });

    it('handles fractional amounts', () => {
        expect(paymentService.getOrderBalance(59.97, payments(19.99))).toBeCloseTo(39.98, 10);
    });
});
