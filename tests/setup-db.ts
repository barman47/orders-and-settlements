import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

import OrderModel from '../src/models/Order';
import PaymentModel from '../src/models/Payment';
import RefreshTokenModel from '../src/models/RefreshToken';
import UserModel from '../src/models/User';

// src/db.ts is avoided here: connectDB/disconnectDB call process.exit(1) on
// failure, which would kill the test runner.
// A single-node replica set, not a standalone: paymentService.makePayment opens
// a transaction, which mongod rejects outside a replica set.
let mongod: MongoMemoryReplSet;

beforeAll(async () => {
    mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(mongod.getUri());
    // Every model, not just User: the indexes are part of the schema under
    // test, and building them here is what lets a test assert a query plan.
    await Promise.all(
        [UserModel, OrderModel, PaymentModel, RefreshTokenModel].map((model) => model.syncIndexes())
    );
});

afterEach(async () => {
    const collections = await mongoose.connection.db!.collections();
    await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
});
