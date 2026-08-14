import { PipelineStage } from 'mongoose';

import OrderModel from '@app/models/Order';
import PaymentModel from '@app/models/Payment';
import { OrderStatus } from '@app/types';

import { seedOrder, seedUser } from '../helpers/seed';

/**
 * A missing index breaks nothing that a test can see: the same rows come back,
 * only slower, until the collection is large enough for it to matter. These
 * read the query plan instead, so the listing keeps being served from an index
 * rather than a collection scan followed by an in-memory sort.
 *
 * The shapes below mirror what `orderService` issues; they are asserted here
 * rather than through the service because `explain` reports nothing about the
 * sub-pipelines inside its `$facet`.
 */
interface PlanStage {
    stage?: string;
    indexName?: string;
    inputStage?: PlanStage;
}

interface Explain {
    queryPlanner?: { winningPlan: PlanStage };
    stages?: ({ $cursor?: { queryPlanner: { winningPlan: PlanStage } } } & Record<string, unknown>)[];
}

const winningPlan = (explain: Explain): PlanStage =>
    explain.queryPlanner?.winningPlan ?? explain.stages![0].$cursor!.queryPlanner.winningPlan;

/** The winning plan's stages, outermost first. */
const stagesOf = (plan: PlanStage | undefined): string[] =>
    plan ? [plan.stage ?? '', ...stagesOf(plan.inputStage)] : [];

const indexOf = (plan: PlanStage | undefined): string | undefined =>
    plan ? plan.indexName ?? indexOf(plan.inputStage) : undefined;

const explainOrders = (pipeline: PipelineStage[]): Promise<Explain> =>
    OrderModel.aggregate(pipeline).explain() as unknown as Promise<Explain>;

let userId: string;

beforeEach(async () => {
    const user = await seedUser();
    userId = user._id.toString();
    await seedOrder(user._id);
});

const asObjectId = () => OrderModel.schema.path('user').cast(userId);

describe('the orders listing', () => {
    it('reads a page from an index instead of sorting the match in memory', async () => {
        const plan = winningPlan(
            await explainOrders([
                { $match: { user: asObjectId() } },
                { $sort: { dueDate: 1, _id: 1 } },
                { $skip: 0 },
                { $limit: 20 }
            ])
        );

        expect(stagesOf(plan)).toContain('IXSCAN');
        // A SORT here would mean the whole match is loaded and ordered before
        // the page is taken — the thing the compound index exists to avoid.
        expect(stagesOf(plan)).not.toContain('SORT');
        expect(indexOf(plan)).toBe('user_1_dueDate_1__id_1');
    });

    it('reads a status-filtered page from an index too', async () => {
        const plan = winningPlan(
            await explainOrders([
                { $match: { user: asObjectId(), status: OrderStatus.Pending, dueDate: { $gte: new Date() } } },
                { $sort: { dueDate: 1, _id: 1 } },
                { $limit: 20 }
            ])
        );

        expect(stagesOf(plan)).not.toContain('SORT');
        expect(indexOf(plan)).toBe('user_1_status_1_dueDate_1__id_1');
    });
});

describe('the export range', () => {
    it('reads the created-at range from an index', async () => {
        const plan = winningPlan(
            await explainOrders([
                { $match: { user: asObjectId(), createdAt: { $gte: new Date(0), $lte: new Date() } } },
                { $sort: { createdAt: 1 } }
            ])
        );

        expect(stagesOf(plan)).not.toContain('SORT');
        expect(indexOf(plan)).toBe('user_1_createdAt_1');
    });
});

describe('the payments join', () => {
    it('scans no collections, however many orders are on the page', async () => {
        const [lookupStage] = (
            await explainOrders([
                { $match: { user: asObjectId() } },
                { $limit: 20 },
                {
                    $lookup: {
                        from: PaymentModel.collection.name,
                        let: { orderId: { $toString: '$_id' } },
                        pipeline: [
                            { $match: { $expr: { $eq: ['$orderId', '$$orderId'] } } },
                            { $sort: { date: 1 } }
                        ],
                        as: 'payments'
                    }
                }
            ])
        ).stages!.filter((stage) => '$lookup' in stage) as unknown as {
            collectionScans: number;
            indexesUsed: string[];
        }[];

        // The join runs once per order on the page, so an unindexed one is paid
        // twenty times over.
        expect(lookupStage.collectionScans).toBe(0);
        expect(lookupStage.indexesUsed).toEqual(['orderId_1_date_1']);
    });

    it('reads one order\'s payments from the same index', async () => {
        const explain = (await PaymentModel.find({ orderId: 'order-1' })
            .sort({ date: 1 })
            .explain()) as unknown as Explain;
        const plan = winningPlan(explain);

        expect(stagesOf(plan)).not.toContain('SORT');
        expect(indexOf(plan)).toBe('orderId_1_date_1');
    });
});
