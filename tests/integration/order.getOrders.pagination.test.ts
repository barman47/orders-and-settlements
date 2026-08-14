import request from 'supertest';
import { Application } from 'express';

import { buildTestApp } from '../helpers/testApp';
import { authCookie } from '../helpers/auth';
import { seedOrder, seedUser } from '../helpers/seed';
import { DEFAULT_ORDERS_LIMIT, MAX_ORDERS_LIMIT } from '@app/utils/constants';

const ORDERS_URL = '/api/v1/orders';

let app: Application;

beforeAll(() => {
    app = buildTestApp();
});

/**
 * Distinct due dates, so the ordering the paging relies on is unambiguous — and
 * far enough out that these stay `pending` rather than ageing into `overdue`.
 */
const seedOrders = async (howMany: number) => {
    const user = await seedUser();

    for (let index = 0; index < howMany; index += 1) {
        const dueDate = new Date(Date.UTC(2099, 0, index + 1)).toISOString();

        await seedOrder(user._id, { customer: `Customer ${String(index + 1).padStart(2, '0')}`, dueDate });
    }

    return { user, cookie: authCookie(user) };
};

const listPage = (cookie: string, query = '') =>
    request(app).get(query ? `${ORDERS_URL}?${query}` : ORDERS_URL).set('Cookie', cookie);

const customers = (response: request.Response): string[] =>
    (response.body.data ?? []).map((order: { customer: string }) => order.customer);

describe(`GET ${ORDERS_URL} paginated`, () => {
    describe('by default', () => {
        it('returns the first page', async () => {
            const { cookie } = await seedOrders(3);

            const response = await listPage(cookie);

            expect(response.status).toBe(200);
            expect(response.body.pagination).toMatchObject({
                total: 3,
                totalPages: 1,
                currentPage: 1
            });
        });

        it(`caps a page at ${DEFAULT_ORDERS_LIMIT}`, async () => {
            const { cookie } = await seedOrders(DEFAULT_ORDERS_LIMIT + 5);

            const response = await listPage(cookie);

            expect(response.body.data).toHaveLength(DEFAULT_ORDERS_LIMIT);
            expect(response.body.pagination.total).toBe(DEFAULT_ORDERS_LIMIT + 5);
            expect(response.body.pagination.totalPages).toBe(2);
        });

        it('reports the page size in count and the whole set in pagination.total', async () => {
            const { cookie } = await seedOrders(DEFAULT_ORDERS_LIMIT + 5);

            const response = await listPage(cookie);

            expect(response.body.count).toBe(DEFAULT_ORDERS_LIMIT);
            expect(response.body.pagination.total).toBe(DEFAULT_ORDERS_LIMIT + 5);
        });
    });

    describe('walking the pages', () => {
        it('splits the orders without repeating or dropping any', async () => {
            const { cookie } = await seedOrders(5);

            const first = await listPage(cookie, 'page=1&limit=2');
            const second = await listPage(cookie, 'page=2&limit=2');
            const third = await listPage(cookie, 'page=3&limit=2');

            expect(customers(first)).toEqual(['Customer 01', 'Customer 02']);
            expect(customers(second)).toEqual(['Customer 03', 'Customer 04']);
            expect(customers(third)).toEqual(['Customer 05']);

            // The union is the whole set, each exactly once.
            const seen = [...customers(first), ...customers(second), ...customers(third)];
            expect(new Set(seen).size).toBe(5);
        });

        it('offers next and previous where they exist', async () => {
            const { cookie } = await seedOrders(5);

            const first = await listPage(cookie, 'page=1&limit=2');
            const middle = await listPage(cookie, 'page=2&limit=2');
            const last = await listPage(cookie, 'page=3&limit=2');

            expect(first.body.pagination.previous).toBeUndefined();
            expect(first.body.pagination.next).toEqual({ page: 2, limit: 2 });

            expect(middle.body.pagination.previous).toEqual({ page: 1, limit: 2 });
            expect(middle.body.pagination.next).toEqual({ page: 3, limit: 2 });

            expect(last.body.pagination.next).toBeUndefined();
            expect(last.body.pagination.previous).toEqual({ page: 2, limit: 2 });
        });

        it('returns an empty page past the end rather than failing', async () => {
            const { cookie } = await seedOrders(2);

            const response = await listPage(cookie, 'page=9&limit=2');

            expect(response.status).toBe(200);
            expect(response.body.data).toEqual([]);
            expect(response.body.pagination.total).toBe(2);
        });
    });

    describe('with a filter', () => {
        it('counts only what the filter matches, not every order', async () => {
            const { user, cookie } = await seedOrders(3);
            // Due date long past, so this one shows as overdue rather than pending.
            await seedOrder(user._id, { customer: 'Lapsed Co', dueDate: '2020-01-01T00:00:00.000Z' });

            const all = await listPage(cookie, 'limit=2');
            const pending = await listPage(cookie, 'status=pending&limit=2');

            expect(all.body.pagination.total).toBe(4);
            // The total has to come from the same matched set as the page, or the
            // last page of a filtered list is a phantom.
            expect(pending.body.pagination.total).toBe(3);
            expect(pending.body.pagination.totalPages).toBe(2);
            expect(pending.body.data).toHaveLength(2);
        });
    });

    describe('ownership', () => {
        it('counts only the caller\'s orders', async () => {
            const { cookie } = await seedOrders(2);
            const stranger = await seedUser({ email: 'stranger@example.com' });
            await seedOrder(stranger._id, { customer: 'Not Yours' });

            const response = await listPage(cookie);

            expect(response.body.pagination.total).toBe(2);
        });
    });

    describe('an unusable page or limit', () => {
        it.each([
            ['page zero', 'page=0'],
            ['a negative page', 'page=-1'],
            ['a fractional page', 'page=1.5'],
            ['a page that is not a number', 'page=first']
        ])('responds 400 for %s', async (_label, query) => {
            const { cookie } = await seedOrders(1);

            const response = await listPage(cookie, query);

            expect(response.status).toBe(400);
            expect(response.body.errors.page).toBe('Page must be a whole number of at least 1');
        });

        it.each([
            ['limit zero', 'limit=0'],
            ['a negative limit', 'limit=-5'],
            [`a limit above ${MAX_ORDERS_LIMIT}`, `limit=${MAX_ORDERS_LIMIT + 1}`]
        ])('responds 400 for %s', async (_label, query) => {
            const { cookie } = await seedOrders(1);

            const response = await listPage(cookie, query);

            expect(response.status).toBe(400);
            expect(response.body.errors.limit).toBe(
                `Limit must be a whole number between 1 and ${MAX_ORDERS_LIMIT}`
            );
        });

        it(`accepts the maximum of ${MAX_ORDERS_LIMIT}`, async () => {
            const { cookie } = await seedOrders(1);

            const response = await listPage(cookie, `limit=${MAX_ORDERS_LIMIT}`);

            expect(response.status).toBe(200);
        });
    });
});
