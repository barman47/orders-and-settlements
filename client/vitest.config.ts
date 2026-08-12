import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// A standalone config rather than a `test` key on vite.config.ts: the app config
// runs the TanStack Router codegen plugin, which has nothing to do in a test run.
export default defineConfig({
    plugins: [react()],
    test: {
        environment: 'jsdom',
        setupFiles: ['./tests/setup.ts'],
        include: ['tests/**/*.test.{ts,tsx}'],
        restoreMocks: true,
        unstubGlobals: true
    }
});
