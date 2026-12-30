import { defineConfig } from 'vitest/config';
import { cloudflareTest } from '@cloudflare/vitest-pool-workers';

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest({
            wrangler: { configPath: './wrangler.jsonc' },
            miniflare: {
              bindings: {
                // Local Vitest regression bindings for Steps 16-23 suites.
                // NEVER set in wrangler.jsonc or production; Step 24 security tests strip
                // all of these to prove fail-closed production behavior.
                ENABLE_LEGACY_TEST_ROUTES: 'true',
                ALLOW_TEST_CLOCK_HEADER: 'true',
                ALLOW_DEV_FALLBACK_SECRETS: 'true',
                ALLOW_LOCAL_DEV_OAUTH: 'true',
                ALLOW_SYNTHETIC_RECEIPT_BYTES: 'true',
                VERIFIED_REVIEWER_EMAILS:
                  'reviewer.*@synth.ledgerdesk.test,reviewer2.*@synth.ledgerdesk.test,wareviewer.*@synth.ledgerdesk.test',
              },
            },
          }),
        ],
        test: {
          name: 'workers',
          include: [
            'test/*.test.ts',
            'test/tenant/**/*.workers.test.ts',
            'test/cross-tenant/**/*.workers.test.ts',
            'test/privacy/**/*.workers.test.ts',
            'test/search/**/*.workers.test.ts',
            'test/mcp/**/*.workers.test.ts',
            'test/screens/**/*.workers.test.ts',
            'test/dashboard/**/*.workers.test.ts',
            'test/skills/**/*.workers.test.ts',
            'test/plugin/**/*.workers.test.ts',
            'test/channel/**/*.workers.test.ts',
            'test/operations/**/*.workers.test.ts',
            'test/learning/**/*.workers.test.ts',
            'test/moat/**/*.workers.test.ts',
            'test/long-work/**/*.workers.test.ts',
            'test/security/**/*.workers.test.ts',
            'test/load/**/*.workers.test.ts',
            'test/billing/**/*.workers.test.ts',
          ],
          testTimeout: 45_000,
        },
      },
      {
        test: {
          name: 'contract',
          environment: 'node',
          include: [
            'test/contract/**/*.test.ts',
            'test/edge-cases/**/*.test.ts',
            'test/tenant/**/*.contract.test.ts',
            'test/cross-tenant/**/*.contract.test.ts',
            'test/privacy/**/*.contract.test.ts',
            'test/search/**/*.contract.test.ts',
            'test/security/**/*.contract.test.ts',
          ],
          testTimeout: 60_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
