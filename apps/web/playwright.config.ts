import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:4000',
    viewport: { width: 360, height: 740 },
    trace: 'retain-on-failure',
    permissions: [],
  },
  reporter: 'list',
});
