import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

import UserModel from '../src/models/User';

// src/db.ts is avoided here: connectDB/disconnectDB call process.exit(1) on
// failure, which would kill the test runner.
let mongod: MongoMemoryServer;

beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await UserModel.syncIndexes();
});

afterEach(async () => {
    const collections = await mongoose.connection.db!.collections();
    await Promise.all(collections.map((collection) => collection.deleteMany({})));
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
});
