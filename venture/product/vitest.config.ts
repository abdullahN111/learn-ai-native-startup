import { defineConfig } from 'vitest/config';
import { cloudflareTest } from '@cloudflare/vitest-pool-workers';

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest({
            wrangler: { configPath: './wrangler.jsonc' },
          }),
        ],
        test: {
          name: 'workers',
          include: ['test/*.test.ts', 'test/tenant/**/*.workers.test.ts'],
        },
      },
      {
        test: {
          name: 'contract',
          environment: 'node',
          include: [
            'test/contract/**/*.test.ts',
            'test/tenant/**/*.contract.test.ts',
          ],
          testTimeout: 20_000,
        },
      },
    ],
  },
});
