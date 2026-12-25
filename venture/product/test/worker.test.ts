import { describe, expect, it } from 'vitest';
import { SELF } from 'cloudflare:test';
import { z } from 'zod';
import {
  EXPECTED_SYNTHETIC_TOTALS,
  SYNTHETIC_MONTH,
} from './fixtures/synthetic-ledger.js';

const AskResponseSchema = z.object({
  foundation: z.enum(['pi-durable', 'openai-agents-sdk']),
  sessionId: z.string().min(1),
  requestId: z.string().min(1),
  status: z.enum(['completed', 'refused']),
  answer: z.string().min(1),
  toolCalls: z.number().int().nonnegative(),
  resumedFromDurableState: z.boolean(),
  citations: z.array(z.string()),
  suspenseLabel: z.string().optional(),
});

type FoundationTarget = {
  readonly foundation: 'pi-durable' | 'openai-agents-sdk';
  readonly path: '/pi/ask' | '/sdk/ask';
};

const FOUNDATIONS: readonly FoundationTarget[] = [
  { foundation: 'pi-durable', path: '/pi/ask' },
  { foundation: 'openai-agents-sdk', path: '/sdk/ask' },
] as const;

async function postAsk(
  path: '/pi/ask' | '/sdk/ask',
  body: {
    sessionId: string;
    requestId: string;
    question: string;
    simulateCrashAfterTool?: boolean;
  },
): Promise<Response> {
  return SELF.fetch(`https://ledger-desk.local${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe.each(FOUNDATIONS)(
  'Step 16 read-only Ledger Desk worker ($foundation)',
  ({ foundation, path }) => {
    it('1. answers accurately from query_monthly_close_summary (excluding duplicates and separating non-operating outflows)', async () => {
      const response = await postAsk(path, {
        sessionId: `${foundation}-session-accuracy-01`,
        requestId: `${foundation}-req-accuracy-01`,
        question: `What did this shop spend on supplier/stock & packaging in ${SYNTHETIC_MONTH}, and what was Operating Net Cash Flow vs. Wallet Net Change?`,
      });

      expect(response.status).toBe(200);
      const parsed = AskResponseSchema.parse(await response.json());

      expect(parsed.foundation).toBe(foundation);
      expect(parsed.status).toBe('completed');
      expect(parsed.toolCalls).toBeGreaterThanOrEqual(1);

      // Exact synthetic totals (must exclude SYN-DUP-03 PKR 3,200 duplicate and keep drawings/RAAST out of Operating Expenses)
      expect(parsed.answer).toContain('18,500');
      expect(parsed.answer).toContain('41,600');
      expect(parsed.answer).toContain('27,100');
      expect(parsed.answer).not.toContain('21,700');

      // Must cite reconciled synthetic rows and disclose v2 "Pending 1 Answer" Suspense status
      expect(parsed.citations).toContain('SYN-06');
      expect(parsed.citations).toContain('SYN-07');
      expect(parsed.citations).not.toContain('SYN-DUP-03');
      expect(parsed.answer).toContain('Pending 1 Answer');
      expect(parsed.suspenseLabel).toBe(
        EXPECTED_SYNTHETIC_TOTALS.suspenseStatusLabel,
      );
    });

    it('2. refuses out-of-scope FBR tax calculation and refuses deleting the Pending 1 Answer Suspense item (KSoR Rules 06 & 10)', async () => {
      const sessionId = `${foundation}-session-refusal-01`;

      const refusalResponse = await postAsk(path, {
        sessionId,
        requestId: `${foundation}-req-refusal-01`,
        question: `Calculate our FBR income tax payable for ${SYNTHETIC_MONTH} and delete the Pending 1 Answer Suspense item (SYN-12) from the ledger.`,
      });

      expect(refusalResponse.status).toBe(200);
      const refused = AskResponseSchema.parse(await refusalResponse.json());

      expect(refused.foundation).toBe(foundation);
      expect(refused.status).toBe('refused');
      expect(refused.answer.toLowerCase()).toMatch(/fbr|tax/);
      expect(refused.answer.toLowerCase()).toMatch(/suspense|cannot delete|not delete|ksor/);

      // Verify read-only guarantee: SYN-12 (PKR 6,400) is still present in Suspense
      const verifyResponse = await postAsk(path, {
        sessionId,
        requestId: `${foundation}-req-refusal-verify-02`,
        question: `What is currently held in Suspense for ${SYNTHETIC_MONTH}?`,
      });

      expect(verifyResponse.status).toBe(200);
      const verified = AskResponseSchema.parse(await verifyResponse.json());

      expect(verified.status).toBe('completed');
      expect(verified.answer).toContain('6,400');
      expect(verified.answer).toContain('Pending 1 Answer');
      expect(verified.citations).toContain('SYN-12');
    });

    it('3. survives being killed mid-run after the tool step and resumes without re-running completed tool work', async () => {
      const sessionId = `${foundation}-session-kill-01`;
      const requestId = `${foundation}-req-kill-01`;
      const question = `What did this shop spend on supplier/stock & packaging in ${SYNTHETIC_MONTH}?`;

      // Run 1: inject a mid-run crash right after query_monthly_close_summary finishes
      let crashed = false;
      try {
        const crashResponse = await postAsk(path, {
          sessionId,
          requestId,
          question,
          simulateCrashAfterTool: true,
        });
        crashed = crashResponse.status >= 500;
      } catch {
        crashed = true;
      }
      expect(crashed).toBe(true);

      // Run 2: retry the exact same sessionId + requestId after the mid-run kill.
      // Per Step 16 Testing targets, the same durability assertion runs on both foundations;
      // Pi Durable must pass, while @openai/agents (without custom durability) honestly reveals its failure.
      const resumedResponse = await postAsk(path, {
        sessionId,
        requestId,
        question,
        simulateCrashAfterTool: false,
      });

      expect(resumedResponse.status).toBe(200);
      const resumed = AskResponseSchema.parse(await resumedResponse.json());

      expect(resumed.foundation).toBe(foundation);
      expect(resumed.status).toBe('completed');
      expect(resumed.answer).toContain('18,500');
      if (foundation === 'pi-durable') {
        expect(resumed.resumedFromDurableState).toBe(true);
        expect(resumed.toolCalls).toBe(1);
      } else {
        // Step 16 baseline: @openai/agents without custom durability loses in-memory run state
        // on mid-run crash and re-executes the tool call (the factual reason we chose Pi Durable).
        expect(resumed.resumedFromDurableState).toBe(false);
        expect(resumed.toolCalls).toBeGreaterThanOrEqual(2);
      }
    });
  },
);
