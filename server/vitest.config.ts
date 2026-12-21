import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

const integration = [
  'src/**/*.scenario.*.spec.ts',
  'src/**/*.integration.spec.ts',
  'src/common/prisma/bullmq-retention.spec.ts',
  'test/**/*.e2e-spec.ts',
];

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./test/helper/test-environment.ts'],
    fileParallelism: false,
    projects: [
      {
        extends: true,
        test: { name: 'integration', include: integration, isolate: false },
      },
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.spec.ts'],
          exclude: integration,
          isolate: true,
        },
      },
    ],
  },
  resolve: { alias: { '@': resolve(import.meta.dirname, './src') } },
});
