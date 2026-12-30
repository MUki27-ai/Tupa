import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./test/globalSetup.js'],
    env: { NODE_ENV: 'test', QUIET_NOTIFICATIONS: 'true', UPLOAD_DIR: 'test/.uploads' },
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 120000,
  },
});
