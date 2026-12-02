import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    // Test values only. They override .env so tests never touch a real database.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
      JWT_SECRET: 'test_secret_test_secret_test_secret_123',
      LOG_LEVEL: 'silent',
    },
  },
});
