import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.spec.ts'],
    exclude: ['test/**/*.integration.spec.ts', 'test/**/*.e2e-spec.ts'],
  },
});
