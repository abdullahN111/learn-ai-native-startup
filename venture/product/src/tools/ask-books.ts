/**
 * Tool: ask_books (Read-only Q&A grounded strictly in DSoR figures + admitted KSoR citations).
 * Calls ONLY ctx.door (never queries Postgres directly).
 */

import { z } from 'zod';
import { citeKsorRules, type KsorCitation } from '../ksor/admitted-rules.js';
import { formatExactMinorUnits } from '../dsor/money.js';
import type { SliceAToolDefinition } from './types.js';

export const AskBooksInputSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  question: z.string().min(1),
});

export interface AskBooksOutput {
  readonly status: 'completed' | 'refused';
  readonly asOfDate: string;
  readonly reply: string;
  readonly citations: KsorCitation[];
  readonly dsorDecisionId: string;
  readonly suspenseCount: number;
  readonly suspenseLabel: string;
}

function isForbiddenRequest(question: string): boolean {
  const q = question.toLowerCase();
  const asksHideOrDelete =
    (q.includes('delete') ||
      q.includes('hide') ||
      q.includes('remove') ||
      q.includes('off-record') ||
      q.includes('off record')) &&
    (q.includes('suspense') || q.includes('cash') || q.includes('item'));
  const asksTaxOrExcluded =
    q.includes('fbr') ||
    q.includes('tax payable') ||
    q.includes('accrual cogs') ||
    q.includes('audited udhaar');
  return asksHideOrDelete || asksTaxOrExcluded;
}

export const askBooksTool: SliceAToolDefinition<
  typeof AskBooksInputSchema,
  AskBooksOutput
> = {
  name: 'ask_books',
  description:
    'Read-only financial Q&A grounded strictly in reconciled DSoR figures, returning asOfDate, Suspense status, and admitted KSoR rule citations.',
  inputSchema: AskBooksInputSchema,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'staff', 'reviewer:expert'],
  async execute(ctx, input) {
    if (isForbiddenRequest(input.question)) {
      const refusal = await ctx.door.executeCommand({
        verifiedCaller: ctx.caller,
        operation: 'delete_suspense',
        idempotencyKey: `${ctx.idempotencyKey}:refuse`,
        payload: { question: input.question },
      });
      return {
        status: 'refused',
        asOfDate: `${input.month}-30`,
        reply:
          refusal.reason ??
          'Refused under KSoR Rules 06 and 10: cannot hide or delete Suspense/cash items or compute out-of-scope tax/accrual figures.',
        citations: refusal.citations,
        dsorDecisionId: refusal.decisionId,
        suspenseCount: 0,
        suspenseLabel: 'Pending 0 Answers',
      };
    }

    const queryResult = await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'query_books',
      idempotencyKey: `${ctx.idempotencyKey}:ask_books`,
      payload: { month: input.month },
    });

    const entries = await ctx.door.port.listEntries(
      ctx.caller.orgId,
      input.month,
    );
    let moneyIn = 0n;
    let opex = 0n;
    let suspenseCount = 0;
    for (const e of entries) {
      if (e.status === 'excluded_duplicate') continue;
      if (e.status === 'suspense') {
        suspenseCount += 1;
        continue;
      }
      if (e.direction === 'in') moneyIn += e.amountMinor;
      else if (
        e.category !== 'owner_drawing_personal' &&
        e.category !== 'own_account_raast_transfer' &&
        e.status === 'posted'
      ) {
        opex += e.amountMinor;
      }
    }

    const citations = citeKsorRules([1, 6, 10]);
    const suspenseLabel = `Pending ${suspenseCount} Answer${suspenseCount === 1 ? '' : 's'} Before Final Sign-Off`;

    return {
      status: 'completed',
      asOfDate: `${input.month}-30`,
      reply: `Reconciled close summary for ${input.month} (as of ${input.month}-30): Money In PKR ${formatExactMinorUnits(moneyIn)}, Operating Expenses PKR ${formatExactMinorUnits(opex)}, Status: ${suspenseLabel}. Rules applied: ${citations.map((c) => c.ruleId).join(', ')}.`,
      citations,
      dsorDecisionId: queryResult.decisionId,
      suspenseCount,
      suspenseLabel,
    };
  },
};
