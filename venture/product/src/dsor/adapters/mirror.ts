/**
 * Step 45 (Phase 3 Option C Hardened): External DSoR Mirror Freshness & Split Staleness Guard
 * (`venture/product/src/dsor/adapters/mirror.ts`).
 *
 * Mirror Rule (founder-locked `2026-12-30` in `venture/product/docs/architecture.md` §6):
 * - The customer's external accounting system (e.g., QuickBooks Online) is the source of truth
 *   and is read live before any write.
 * - Neon mirrors ONLY what Ledger Desk needs to work and prove itself:
 *   1. Immutable audit log of every DSoR decision/action,
 *   2. Search embeddings (`passages`) carrying `source_id` and `last_synced_at`,
 *   3. Anonymized golden-set fixtures.
 * - Refreshed by vendor change notifications (webhooks / CDC feed) + nightly check.
 * - Split Staleness Limit (Phase 3 Q3 Option C):
 *   - **Off-close:** `MIRROR_STALENESS_LIMIT_HOURS = 24` hours (`24h`).
 *   - **Active close (`activeClose: true`):** `MIRROR_ACTIVE_CLOSE_STALENESS_LIMIT_HOURS = 1` hour (`1h`)
 *     so a dropped QBO webhook during close week never answers silently from yesterday's mirror.
 */

export const MIRROR_STALENESS_LIMIT_HOURS = 24 as const;
export const MIRROR_ACTIVE_CLOSE_STALENESS_LIMIT_HOURS = 1 as const;

export type MirrorSyncSource =
  | 'webhook_change_feed'
  | 'nightly_sync'
  | 'manual_refresh';

export interface MirrorFreshnessResult {
  readonly stale: boolean;
  readonly activeClose: boolean;
  readonly limitHours: number;
  readonly lastSyncedAt: string | null;
  readonly ageHours: number | null;
  readonly warning?: string;
}

export function evaluateMirrorFreshness(params: {
  readonly lastSyncedAt: string | null;
  readonly nowIso?: string | undefined;
  readonly activeClose?: boolean | undefined;
  readonly limitHours?: number | undefined;
}): MirrorFreshnessResult {
  const activeClose = params.activeClose === true;
  const limitHours =
    params.limitHours ??
    (activeClose
      ? MIRROR_ACTIVE_CLOSE_STALENESS_LIMIT_HOURS
      : MIRROR_STALENESS_LIMIT_HOURS);

  if (!params.lastSyncedAt) {
    return {
      stale: true,
      activeClose,
      limitHours,
      lastSyncedAt: null,
      ageHours: null,
      warning: `External mirror is stale (never synced; ${activeClose ? 'active-close ' : ''}limit ${limitHours}h). Refresh from vendor before relying on mirrored search or close-pack data.`,
    };
  }

  const syncedMs = Date.parse(params.lastSyncedAt);
  const nowMs = Date.parse(params.nowIso ?? new Date().toISOString());
  if (!Number.isFinite(syncedMs) || !Number.isFinite(nowMs)) {
    return {
      stale: true,
      activeClose,
      limitHours,
      lastSyncedAt: params.lastSyncedAt,
      ageHours: null,
      warning: `External mirror timestamp is invalid and treated as stale (limit ${limitHours}h).`,
    };
  }

  const ageHours = Number(
    Math.max(0, (nowMs - syncedMs) / (1000 * 60 * 60)).toFixed(2),
  );
  const stale = ageHours > limitHours;
  return {
    stale,
    activeClose,
    limitHours,
    lastSyncedAt: params.lastSyncedAt,
    ageHours,
    ...(stale
      ? {
          warning: `External mirror is stale (${ageHours}h since last sync, exceeds ${activeClose ? 'active-close ' : ''}${limitHours}h limit). Trigger webhook/nightly refresh or read live from vendor.`,
        }
      : {}),
  };
}
