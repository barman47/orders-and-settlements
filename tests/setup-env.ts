// Must run before src/config.ts, which snapshots process.env at import time.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.JWT_EXPIRE = '3600000';
process.env.CLIENT_URL = 'http://localhost:3000';

export {};
