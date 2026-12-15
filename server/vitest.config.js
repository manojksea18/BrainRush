import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    env: { NODE_ENV: 'test', MONGODB_URI: 'set-in-setup', JWT_SECRET: 'test-secret-test-secret-test-secret-123' },
    hookTimeout: 120_000,
  },
});
