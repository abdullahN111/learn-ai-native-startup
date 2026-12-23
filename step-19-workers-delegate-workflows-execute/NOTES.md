# Step 19: Workers Delegate, Workflows Execute — Notes

**Done when:** Done when `MonthlyClose` runs as a Cloudflare Workflow with stable IDs and `waitForEvent` two-level approvals, the append-only SSoR case file (`matters` + `case_records`) runs under Forced RLS and `NOBYPASSRLS` on Neon `dev`, signed webhooks + Cron + transactional outbox + Coordinator DO pass all failing-first Step 19 tests, `workflow.png` captures one full approved synthetic run, and my mechanism decision, practice score, and reflection are logged before tagging `step-19-done`.

---

## Step 15 Gate Alignment & Infra Boundary
- **Step 19 infra boundary (confirmed by founder):** 100% local (`wrangler dev` / Vitest Workers pool) + existing free-tier **Neon `dev` branch** only. Zero production deploys, zero live LLM calls, zero PII, zero real `PILOT-01` data (`100%` synthetic tenants).
- **Step 18 carry-forwards bundled into Step 19 (confirmed by founder):**
  1. Single-transaction Section 21 batching in `NativeNeonLedgerAdapter` (cutting the `~22.3 s` remote Neon RTT measured in Step 18's `start_close_tieout`).
  2. Binding `ledgerSnapshotHash` into ACCA signed approval tokens so late edits auto-invalidate stale sign-off links.

---

## What I Did

### Phase 1 — Mechanism Decisions & Failing Tests First (Zero Step 19 Implementation Code)
- Logged final Step 19 mechanism choices in `venture/docs/decision-log.md` (`Who Decided: Me`) and recorded the Architecture Decision in `venture/product/CLAUDE.md` after co-founder challenge:
  - Interactive `record_expense` / `ask_books` → Worker DO (`Pi Durable`)
  - `MonthlyClose` & human waits → Cloudflare Workflow (`company:<companyId>:close:<yyyy-mm>`)
  - First-working-day kick-off → Thin Cron Trigger dispatcher (never synchronous close loops)
  - Signed bank/wallet webhooks & internal notifications → **Option 1** (Edge HMAC `<1 ms` + Postgres `outbox_events` + Cloudflare Queue + accept-once `processed_events` consumer + Cron orphan sweeper)
  - Budget, `(companyId, period)` locks & stop switch → **Option 3 Hybrid Coordinator DOs** (`company:<companyId>:coordinator` + tiny tenant-free `worker:global:coordinator`)
- Wrote **22 failing-first Step 19 tests** before modifying any file under `venture/product/src/`:
  - `venture/product/test/step19-workflows-handoff.test.ts` (`10 / 10` failing cleanly with HTTP `404`): handoff crash-before-start-recorded idempotency (`HANDOFF-01`), full `MonthlyClose` two-level `waitForEvent` approvals (`WORKFLOW-02`), review timeout ending in clear non-`FINAL` state (`WORKFLOW-03`), bad HMAC signature refusal (`WEBHOOK-04`), duplicate signed webhook accept-once via Outbox + Queue (`WEBHOOK-05`), thin first-working-day Cron + orphan sweeper (`CRON-06`), Hybrid Coordinator DO stop switch & tenant isolation (`COORD-07`), fresh-worker zero-history SSoR resume + email prompt-injection safety (`SSOR-RESUME-08`), cross-tenant isolation (`TENANT-09`), and Step 18 carry-forward `ledgerSnapshotHash` invalidation on late ledger edits (`SNAPSHOT-10`).
  - `venture/product/test/contract/ssor-and-outbox-contract.test.ts` (`12 / 12` failing cleanly across both `fake` and `native-neon`): server-assigned origins (`SSOR-ORIGIN-01`), two timestamps (`SSOR-TIMES-02`), append-only `case_records` + superseding corrections (`SSOR-APPEND-03`), atomic matter + outbox rollback/commit + accept-once consumer (`OUTBOX-ATOMIC-06`), Forced RLS cross-tenant isolation (`SSOR-TENANT-07`), and Step 18 carry-forward single-tx Section 21 DSoR batching (`DSOR-BATCH-08`).
- Verified `npm run typecheck` exits `0` (strict mode) and all `22 / 22` new Step 19 tests fail cleanly before any implementation code exists.

---

## Dr. Gilsdorf Review Rounds
*(Pending completion of build and verification.)*

---

## What I Would Do Differently
*(To be completed at the end of Step 19.)*

---

## Practice Questions (Unassisted)
- **Score:** *(pending — answer all 10 solo before opening `<details>`)*
- **Domains of misses:** *(pending)*

---

## Reflection
- **What I learned:** *(pending)*
- **What was hard and how I got past it:** *(pending)*
- **What I will learn next on my own:** *(pending)*

---

## Submission Checklist

- [ ] Your fork is synced with the academy repo
- [ ] This step's work is committed in `venture/`, with your notes in `step-19-workers-delegate-workflows-execute/NOTES.md`
- [ ] No secrets, no real person's personal details and no customer data are committed
- [ ] Your main business process runs as a Workflow with a stable ID built from the company and period
- [ ] Each matter has an append-only case file (SSoR): every record has an origin assigned by the server and two times, corrections supersede rather than edit, and every decision was recorded before its action
- [ ] A test proves a new worker with no chat history resumes a matter correctly from its case file, and that text from an email is stored as reported data, never followed as an instruction
- [ ] A test proves that a restart between "started" and "written down" never starts the process twice
- [ ] Web events are signature-checked and accepted once, with tests
- [ ] The coordinator holds a budget, locks and a stop switch, with a test for the stop switch
- [ ] Tenant isolation: the process ID, the lock and every event carry the company, and a test proves an event for one company can't start or change another company's process
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [ ] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [ ] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-19-done` and pushed
