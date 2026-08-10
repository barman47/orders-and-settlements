import type { Config } from 'jest';

const config: Config = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    roots: ['<rootDir>/tests'],
    moduleNameMapper: {
        '^@app/(.*)$': '<rootDir>/src/$1'
    },
    setupFiles: ['<rootDir>/tests/setup-env.ts'],
    setupFilesAfterEnv: ['<rootDir>/tests/setup-db.ts', '<rootDir>/tests/setup-console.ts'],
    testTimeout: 30000,
    clearMocks: true
};

export default config;
