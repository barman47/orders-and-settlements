import type { CreateLineItemPayload, OrderTotals } from '../types';

/**
 * Mirrors orderService.getTotals on the API, which is the only place these are
 * ever computed for real — the form shows a preview, the server owns the value.
 */
export const getTotals = (lineItems: CreateLineItemPayload[]): OrderTotals => {
    const subTotal = lineItems.reduce(
        (runningSubTotal, lineItem) => runningSubTotal + lineItem.quantity * lineItem.unitPrice,
        0
    );

    // There is no order-level tax or discount, so the total is the subtotal.
    return { subTotal, total: subTotal };
};
