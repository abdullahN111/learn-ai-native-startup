/**
 * Single Role Contract Table for Ledger Desk (Step 20 — Lesson 35.5).
 *
 * Every tool, Workflow start, approval link, /api/v1/* route, and WhatsApp message
 * checks permissions in code against this single table — NEVER by asking the model.
 *
 * Founder's Step 20 Initial Role Table (logged in venture/docs/decision-log.md):
 * - owner:    shop owner (read books, record expenses, answer Suspense, start closes,
 *             manage members/settings, link WhatsApp, company stop switch; NO ACCA sign-off)
 * - reviewer: NDA-bound ACCA human:expert (read books/close packs, approve/reject closes
 *             via signed link when signed in to the right company; NO expense writes or admin)
 * - viewer:   shop manager/staff (strictly read-only: ask_books & query_monthly_close_summary;
 *             cannot record expenses, start closes, stop workers, or approve)
 */

import { z } from 'zod';

export const OrganizationRoleSchema = z.enum(['owner', 'reviewer', 'viewer']);
export type OrganizationRole = z.infer<typeof OrganizationRoleSchema>;

export type RoleAction =
  | 'books:read'
  | 'documents:ingest'
  | 'expense:record'
  | 'records:import'
  | 'close:start'
  | 'close:owner_answer'
  | 'close:approve'
  | 'member:manage'
  | 'settings:manage'
  | 'whatsapp:link'
  | 'coordinator:stop';

/**
 * Single authoritative permission table checked in code across every channel and tool.
 */
export const ROLE_PERMISSION_TABLE: Readonly<
  Record<OrganizationRole, ReadonlySet<RoleAction>>
> = {
  owner: new Set<RoleAction>([
    'books:read',
    'documents:ingest',
    'expense:record',
    'records:import',
    'close:start',
    'close:owner_answer',
    'member:manage',
    'settings:manage',
    'whatsapp:link',
    'coordinator:stop',
  ]),
  reviewer: new Set<RoleAction>([
    'books:read',
    'documents:ingest',
    'close:approve',
    'whatsapp:link',
    'coordinator:stop',
  ]),
  viewer: new Set<RoleAction>([
    'books:read',
    'whatsapp:link',
  ]),
};

/**
 * Tool-name -> RoleAction mapping so every shared Slice A tool enforces the same table.
 */
export const TOOL_ACTION_MAP: Readonly<Record<string, RoleAction>> = {
  query_monthly_close_summary: 'books:read',
  list_open_questions: 'books:read',
  list_exceptions: 'books:read',
  review_open_questions: 'books:read',
  get_job_status: 'books:read',
  ask_books: 'books:read',
  search_documents: 'books:read',
  show_dashboard: 'books:read',
  record_expense: 'expense:record',
  parse_bank_easypaisa_statement: 'records:import',
  start_close: 'close:start',
  halt_close: 'coordinator:stop',
  record_owner_answer: 'close:owner_answer',
  save_review_draft: 'close:owner_answer',
  submit_review_answers: 'close:owner_answer',
  approve_or_reject_close: 'close:approve',
  submit_close_approval: 'close:approve',
};

export function normalizeOrganizationRole(
  rawRole: string | null | undefined,
): OrganizationRole | null {
  if (!rawRole) return null;
  const trimmed = rawRole.trim().toLowerCase();
  // Better Auth organization() allows comma-separated multi-roles; take highest strict match only if single/known
  const parts = trimmed
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  // Deny by default if any unknown role appears or empty
  if (parts.length === 0) return null;
  if (parts.includes('owner')) return 'owner';
  if (parts.includes('reviewer') || parts.includes('reviewer:expert')) {
    return 'reviewer';
  }
  if (parts.includes('viewer')) return 'viewer';
  return null;
}

export function canRolePerform(
  role: OrganizationRole | null | undefined,
  action: RoleAction,
): boolean {
  if (!role) return false;
  return ROLE_PERMISSION_TABLE[role]?.has(action) ?? false;
}

export function assertRoleCanPerform(
  role: OrganizationRole | null | undefined,
  action: RoleAction,
): { readonly allowed: true } | { readonly allowed: false; readonly reason: string } {
  if (!role) {
    return {
      allowed: false,
      reason: `Forbidden: caller has no verified organization role for action "${action}".`,
    };
  }
  if (!canRolePerform(role, action)) {
    return {
      allowed: false,
      reason: `Forbidden: role "${role}" is not permitted to perform "${action}" under the Ledger Desk role contract.`,
    };
  }
  return { allowed: true };
}

export function assertRoleCanRunTool(
  role: OrganizationRole | null | undefined,
  toolName: string,
): { readonly allowed: true } | { readonly allowed: false; readonly reason: string } {
  const action = TOOL_ACTION_MAP[toolName];
  if (!action) {
    return {
      allowed: false,
      reason: `Forbidden: unknown tool "${toolName}" denied by default.`,
    };
  }
  return assertRoleCanPerform(role, action);
}
