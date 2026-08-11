import { LineItem } from '@app/types';
import { orderService } from '@app/services/api/order.service';
import { validLineItemPayload } from '../helpers/factories';

const lineItems = (...items: Array<{ quantity: number; unitPrice: number }>): LineItem[] =>
    items.map((item) => validLineItemPayload(item)) as LineItem[];

describe('orderService.getTotals', () => {
    it('returns zeroes for an order with no line items', () => {
        expect(orderService.getTotals([])).toEqual({ subTotal: 0, total: 0 });
    });

    it('multiplies quantity by unit price for a single line item', () => {
        expect(orderService.getTotals(lineItems({ quantity: 3, unitPrice: 20 }))).toEqual({
            subTotal: 60,
            total: 60
        });
    });

    it('sums every line item into the subtotal', () => {
        const { subTotal } = orderService.getTotals(
            lineItems({ quantity: 2, unitPrice: 50 }, { quantity: 1, unitPrice: 25 })
        );

        expect(subTotal).toBe(125);
    });

    it('charges the same total as the subtotal while nothing is added on top', () => {
        const totals = orderService.getTotals(
            lineItems({ quantity: 2, unitPrice: 50 }, { quantity: 1, unitPrice: 25 })
        );

        expect(totals.total).toBe(totals.subTotal);
    });

    it('does not compound earlier line items into the total', () => {
        const { total } = orderService.getTotals(
            lineItems({ quantity: 1, unitPrice: 10 }, { quantity: 1, unitPrice: 10 }, { quantity: 1, unitPrice: 10 })
        );

        expect(total).toBe(30);
    });

    it('handles fractional unit prices', () => {
        const { subTotal, total } = orderService.getTotals(lineItems({ quantity: 3, unitPrice: 19.99 }));

        expect(subTotal).toBeCloseTo(59.97, 10);
        expect(total).toBeCloseTo(59.97, 10);
    });

    it('does not mutate the line items it was given', () => {
        const items = lineItems({ quantity: 2, unitPrice: 50 });
        const snapshot = JSON.parse(JSON.stringify(items));

        orderService.getTotals(items);

        expect(items).toEqual(snapshot);
    });
});
