# Neon Point-in-Time Backup Restore Drill (`venture/product/docs/restore-drill.md`)

**Date:** `2026-12-28`  
**Verification Code:** [`src/observability/restore-verify.ts`](../src/observability/restore-verify.ts) · [`scripts/verify-restore-drill.mjs`](../scripts/verify-restore-drill.mjs) (`npm run restore:verify`) · `PROD-RESTORE-03` in [`test/contract/step35-production-ready.contract.test.ts`](../test/contract/step35-production-ready.contract.test.ts)  
**Honest Status (`SUBMITTING.md` §4 & Founder Decision 3):**
- **Automated restore-verification script & Neon `dev` dry-run:** **DONE & VERIFIED (`$0.00`)** below.
- **Live Neon point-in-time branch restore execution (creating a restored branch from yesterday's timestamp on Neon `production` / `dev` via Neon CLI or Console):** **`[ ] PENDING`** — founder executes the Neon CLI/Console commands directly once production is populated / freeze lifts, then runs `npm run restore:verify` with `RESTORE_TARGET_DATABASE_URL` and records the live timestamp below.

---

## 1. Exact Founder Runbook: Neon Point-in-Time Restore Drill (You Run the Commands)

Run each command **separately** in your terminal (never paste connection strings into Git or AI chats):

1. **Create a temporary Neon point-in-time branch from yesterday (UTC ISO timestamp, e.g., 24 hours ago):**
   ```powershell
   npx neonctl branches create --project-id <NEON_PROJECT_ID> --parent production --name restore-drill-YYYY-MM-DD --point-in-time "YYYY-MM-DDTHH:MM:SSZ"
   ```
   *(Or in Neon Console: **Branches → Create Branch → Parent: `production` → History: Past point in time → select yesterday's timestamp**.)*

2. **Retrieve the restored branch's connection string (using the `ledger_desk_app` or owner role URL) into a temporary terminal variable only:**
   ```powershell
   $env:RESTORE_TARGET_DATABASE_URL = "<NEON_RESTORED_BRANCH_URL>"
   ```

3. **Run the automated Forced-RLS restore verifier (`npm run restore:verify`):**
   ```powershell
   npm --prefix venture/product run restore:verify -- --org <ORG_ID> --month <YYYY-MM>
   ```
   This connects strictly under `SET LOCAL ROLE ledger_desk_app` (`NOBYPASSRLS`) + `set_config('app.current_org_id', ...)` and verifies:
   - Exact row counts across all 4 governed tables: `ledger_entries`, `dsor_audit_decisions`, `usage`, and `case_records`
   - Exact integer minor-unit ledger net balance (`ledgerNetMinorSum`)
   - Deterministic SHA-256 checksum across ordered rows (`checksumSha256`)
   - Forced-RLS tenant isolation survived the restore intact

4. **Clear the temporary env var and delete the temporary Neon restore branch:**
   ```powershell
   Remove-Item Env:RESTORE_TARGET_DATABASE_URL
   ```
   ```powershell
   npx neonctl branches delete restore-drill-YYYY-MM-DD --project-id <NEON_PROJECT_ID>
   ```

---

## 2. Verified Synthetic Dry-Run Record (Neon `dev`, `2026-12-28`, `$0.00`)

Command run: `npm --prefix venture/product run restore:verify`

| Field | Measured Result (`org_synth_alpha`, `2026-11`) |
| --- | --- |
| **Mode** | `synthetic_dev_dry_run` *(live PITR branch restore pending founder Neon CLI/Console execution)* |
| **Verified At** | `2026-12-28T11:54:50.416Z` |
| **Database Role & Isolation** | `SET LOCAL ROLE ledger_desk_app` (`NOBYPASSRLS`) + Forced RLS |
| **`ledger_entries` count** | **`108`** |
| **`dsor_audit_decisions` count** | **`262`** |
| **`usage` count** | **`0`** *(synthetic `org_synth_m25_*` holds Step 25 usage rows)* |
| **`case_records` count** | **`72`** |
| **`ledgerNetMinorSum`** | **`-42374100`** (`-PKR 423,741.00`) |
| **`checksumSha256`** | `6ba6b1682028f5284d2f749f7df24335bdc98b7d2351b368a683ff1104e9f2d6` |
| **Snapshot Comparison** | **`ok: true` (`0` mismatches)** · Negative tamper check (`PROD-RESTORE-03`) confirmed exit/failure on count or checksum drift |

---

## 3. Live Production PITR Restore Record *(Pending Production Launch)*

- **Status:** **`[ ] PENDING`** (`SUBMITTING.md` §4 — cloud deploy freeze active; production Neon branch not yet populated with real customer closes).
- **Fields to fill on first live production restore drill:**
  - Restored Branch Name: `restore-drill-YYYY-MM-DD`
  - Point-in-Time Timestamp (UTC): `[pending]`
  - Verified Company ID (anonymized) & Month: `[pending]`
  - Row Counts (`ledger_entries` / `dsor_audit_decisions` / `usage` / `case_records`): `[pending]`
  - `checksumSha256` Match: `[pending]`
  - Temporary Branch Deleted Timestamp: `[pending]`
