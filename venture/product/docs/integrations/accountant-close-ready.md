# Deep Integration Spec: Accountant Month-Ready-to-Sign Webhook & Pack Export (`venture/product/docs/integrations/accountant-close-ready.md`)

**Step:** Step 45 — Your Moat (Deep Integration Customers & Accountants Build On)  
**API Version:** `2026-12` (additive on Step 29 Public API `/api/v1/`)  
**Status:** Founder-Locked Spec (`2026-12-30`, `Who Decided: Me` in [`venture/docs/decision-log.md`](../../../docs/decision-log.md))

---

## 1. Why Accountants Build On This Integration

Small ACCA and tax-adviser practices manage 10–30 cash-heavy SME clients each. Checking every shop portal manually wastes reviewer hours and breaks their month-end batching workflow. This integration gives practices two composable primitives they wire directly into their practice tracker, Slack/email triage, or filing folder:

1. **Signed Outbound Webhook (`close.ready_to_sign`):** Fires automatically (and idempotently) when a shop's monthly close passes tie-out and enters `awaiting_acca` sign-off, carrying versioned metadata-only close readiness details signed with per-company `HMAC-SHA256`.
2. **Scoped Pack Export Endpoint (`GET /api/v1/integrations/accountant/close-packs/:month`):** Lets the practice's automation fetch the reconciled cash-basis Monthly Close Pack JSON (totals in exact PKR decimals, KSoR citations, Exception Summary count, `ledgerSnapshotHash`, and active DSoR adapter kind) using the company's scoped API key or verified `reviewer`/`owner` session — strictly bounded to that single company.

---

## 2. Signed Outbound Webhook: `close.ready_to_sign`

Extends [`venture/product/src/webhooks/outbound.ts`](../../src/webhooks/outbound.ts) with event type `close.ready_to_sign`.

### Headers
- `x-ledgerdesk-api-version: 2026-12`
- `x-ledgerdesk-event-id: <stable idempotency eventId>`
- `x-ledgerdesk-event: close.ready_to_sign`
- `x-ledgerdesk-timestamp: <unix epoch seconds>`
- `x-ledgerdesk-signature: sha256=<hex HMAC-SHA256 over "${timestamp}.${rawBody}" using subscription secret>`

### Payload Schema (Version `2026-12`, Zero PII)
```json
{
  "apiVersion": "2026-12",
  "eventId": "evt_close_ready_2026_11_01",
  "eventType": "close.ready_to_sign",
  "orgId": "org_synth_alpha",
  "month": "2026-11",
  "closePackId": "pack_2026_11_01",
  "ledgerSnapshotHash": "sha256_...",
  "adapterKind": "native-neon",
  "pendingSuspenseCount": 0,
  "exportPath": "/api/v1/integrations/accountant/close-packs/2026-11",
  "emittedAt": "2026-12-02T09:00:00.000Z"
}
```

### Security & Tenant Isolation Invariants
1. **Strict company scoping:** Every webhook subscription belongs to exactly one verified `orgId`. Emitting `close.ready_to_sign` for Company A NEVER queries or delivers to Company B's subscriptions.
2. **Per-subscription signing secret (`whsec_...`):** Receivers verify `x-ledgerdesk-signature` with constant-time comparison and reject timestamps outside a `300`-second replay window.
3. **Replay-safe idempotency:** Re-emitting the same `eventId` returns `duplicate: true` without incrementing `actedCount` or sending duplicate HTTP deliveries.
4. **Zero PII:** Payload carries IDs, month, counts, hash, and export path only — zero owner names, emails, phones, CNICs, or raw receipt narration.
5. **HTTPS only:** Non-HTTPS webhook URLs are rejected (`400`).

---

## 3. Scoped Export Endpoint: `GET /api/v1/integrations/accountant/close-packs/:month`

### Authorization & Scoping
- Accepts **either**:
  - Verified Better Auth session for an active `owner` or `reviewer` (`reviewer:expert`) of that company (`viewer` → `403`), **OR**
  - Scoped Step 29 company API key (`Authorization: Bearer ld_live_...`) with scope `read:close_pack` (or `read:books`).
- **Tenant binding:** `orgId` comes strictly from the verified session or hashed API key record. Any spoofed `x-org-id` header or `?orgId=` query parameter differing from the verified `orgId` fails closed with **`403`**.
- **Version header:** Returns `x-ledgerdesk-api-version: 2026-12` and `Cache-Control: private, no-store`.

### Response Body (`200 OK`, Exact Decimals, Zero PII)
```json
{
  "apiVersion": "2026-12",
  "orgId": "org_synth_alpha",
  "month": "2026-11",
  "asOfDate": "2026-11-30",
  "adapterKind": "native-neon",
  "closeStatus": "awaiting_acca",
  "ledgerSnapshotHash": "sha256_...",
  "totals": {
    "currency": "PKR",
    "cashInPkr": "485000.00",
    "cashOutPkr": "312450.00",
    "netCashFlowPkr": "172550.00",
    "suspenseCount": 0,
    "entryCount": 14
  },
  "mirrorFreshness": {
    "stale": false,
    "lastSyncedAt": "2026-12-02T08:55:00.000Z"
  },
  "ksorCitations": [
    { "ruleId": "rules/01-cash-basis-timing.md", "version": "..." },
    { "ruleId": "rules/10-month-end-tie-out-and-sign-off-checks.md", "version": "..." }
  ],
  "signOffRequiredBy": "human:expert"
}
```

### Error Codes
- `400` — Invalid `:month` format (must match `YYYY-MM`).
- `401` — Missing or invalid session / API key.
- `403` — Role lacks `read:close_pack` (`viewer` denied), API key lacks scope, or cross-tenant spoof detected.
- `404` — No close pack or entries found for that company and month.
