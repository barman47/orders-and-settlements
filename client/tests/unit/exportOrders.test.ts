import { describe, expect, it } from 'vitest';

import { OrderStatus, type OrderWithPayments, type Payment } from '../../src/types';
import { escapeCsvCell, toCsv } from '../../src/utils/csv';
import { EXPORT_HEADERS, buildOrdersCsv, exportFilename, toExportRows } from '../../src/utils/exportOrders';

const buildPayment = (overrides: Partial<Payment> = {}): Payment => ({
    _id: 'payment-1',
    amount: 400,
    date: '2026-06-05T00:00:00.000Z',
    status: 'paid',
    orderId: 'order-1',
    ...overrides
});

const buildOrder = (overrides: Partial<OrderWithPayments> = {}): OrderWithPayments => ({
    _id: 'order-1',
    customer: 'Acme Ltd',
    dueDate: '2099-06-30T00:00:00.000Z',
    lineItems: [{ _id: 'line-1', description: 'Widget', quantity: 2, unitPrice: 500 }],
    status: OrderStatus.Pending,
    subTotal: 1000,
    total: 1000,
    user: 'user-1',
    createdAt: '2026-06-02T09:00:00.000Z',
    payments: [],
    ...overrides
});

describe('escapeCsvCell', () => {
    it('leaves an ordinary value alone', () => {
        expect(escapeCsvCell('Acme Ltd')).toBe('Acme Ltd');
    });

    it.each([
        ['a comma', 'Acme, Ltd', '"Acme, Ltd"'],
        ['a newline', 'Acme\nLtd', '"Acme\nLtd"'],
        ['a carriage return', 'Acme\rLtd', '"Acme\rLtd"']
    ])('quotes a value containing %s', (_label, value, expected) => {
        expect(escapeCsvCell(value)).toBe(expected);
    });

    it('doubles a quote already inside, and wraps the result', () => {
        expect(escapeCsvCell('Acme "The Firm" Ltd')).toBe('"Acme ""The Firm"" Ltd"');
    });

    it.each([
        ['=', '=1+1'],
        ['+', '+1'],
        ['-', '-1+1'],
        ['@', '@SUM(A1)']
    ])('neutralises a value starting with %s so a spreadsheet cannot run it', (_label, value) => {
        // Otherwise a customer name is executable when the file is opened.
        expect(escapeCsvCell(value)).toBe(`'${value}`);
    });

    it.each([
        ['null', null],
        ['undefined', undefined]
    ])('renders %s as an empty cell', (_label, value) => {
        expect(escapeCsvCell(value)).toBe('');
    });
});

describe('toCsv', () => {
    it('joins with CRLF, which is what the format specifies', () => {
        expect(toCsv(['a', 'b'], [[1, 2]])).toBe('a,b\r\n1,2');
    });
});

describe('toExportRows', () => {
    it('writes one row per payment, repeating the order alongside each', () => {
        const rows = toExportRows([
            buildOrder({
                status: OrderStatus.PartiallyPaid,
                payments: [
                    buildPayment({ _id: 'p1', amount: 400, date: '2026-06-05T00:00:00.000Z', note: 'Deposit' }),
                    buildPayment({ _id: 'p2', amount: 250, date: '2026-06-20T00:00:00.000Z' })
                ]
            })
        ]);

        expect(rows).toHaveLength(2);
        expect(rows[0]).toEqual([
            'order-1',
            'Acme Ltd',
            OrderStatus.PartiallyPaid,
            '2026-06-02',
            '2099-06-30',
            1000,
            650,
            350,
            '2026-06-05',
            400,
            'Deposit'
        ]);
        // Order-level figures repeat rather than only appearing on the first row,
        // so any single row is meaningful on its own once filtered.
        expect(rows[1].slice(0, 8)).toEqual(rows[0].slice(0, 8));
        expect(rows[1].slice(8)).toEqual(['2026-06-20', 250, '']);
    });

    it('still lists an order with no payments, with the payment columns empty', () => {
        const rows = toExportRows([buildOrder()]);

        expect(rows).toHaveLength(1);
        expect(rows[0].slice(8)).toEqual(['', '', '']);
        expect(rows[0][6]).toBe(0);
        expect(rows[0][7]).toBe(1000);
    });

    it('derives amount paid and due from the payments, not the stored status', () => {
        const rows = toExportRows([
            buildOrder({ status: OrderStatus.Pending, payments: [buildPayment({ amount: 400 })] })
        ]);

        expect(rows[0][6]).toBe(400);
        expect(rows[0][7]).toBe(600);
    });

    it('marks a lapsed order overdue, as the dashboard does', () => {
        const rows = toExportRows([buildOrder({ dueDate: '2020-01-01T00:00:00.000Z' })]);

        expect(rows[0][2]).toBe(OrderStatus.Overdue);
    });

    it('shows the created date the range filtered on, alongside the due date', () => {
        const rows = toExportRows([buildOrder({ payments: [buildPayment()] })]);

        expect(rows[0][3]).toBe('2026-06-02');
        expect(rows[0][4]).toBe('2099-06-30');
        expect(rows[0][8]).toBe('2026-06-05');
    });
});

describe('buildOrdersCsv', () => {
    it('leads with the headers', () => {
        const csv = buildOrdersCsv([buildOrder()]);

        expect(csv.split('\r\n')[0]).toBe(EXPORT_HEADERS.join(','));
    });

    it('writes a row for every order', () => {
        const csv = buildOrdersCsv([buildOrder({ _id: '1' }), buildOrder({ _id: '2' })]);

        expect(csv.split('\r\n')).toHaveLength(3);
    });

    it('escapes a customer name that would otherwise break the columns', () => {
        const csv = buildOrdersCsv([buildOrder({ customer: 'Acme, "The Firm", Ltd' })]);

        expect(csv).toContain('"Acme, ""The Firm"", Ltd"');
    });
});

describe('exportFilename', () => {
    it('names the file after the range it covers', () => {
        expect(exportFilename('2026-06-01', '2026-06-30')).toBe('orders-2026-06-01-to-2026-06-30.csv');
    });
});
