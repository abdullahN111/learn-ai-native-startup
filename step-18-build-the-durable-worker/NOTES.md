# Step 18: Build the Durable Worker — Notes

**Done when:** Done when the Slice A Pi Durable worker passes all 13 `spec.md` failure tests, `src/dsor/` passes the shared contract + cross-tenant isolation tests identically on both `native-neon` (Forced RLS, `NOBYPASSRLS`, append-only audit) and `fake` adapters, signed approval links and local R2 receipts work end-to-end, `cost-report.md` prices 50 synthetic jobs against our cost model, and my review/decisions/reflection are logged before tagging `step-18-done`.

---

## Step 15 Gate Alignment Note
- `PILOT-01` Trigger 3 (`PKR 3,500`) remains pending clearance and Trigger 4 (written ACCA quote + timed logs) remains pending final entry.
- **Step 18 infra boundary (confirmed by founder):** Keep all Cloudflare production deploys frozen until Triggers 3 & 4 clear; keep R2 100% local via Wrangler/Miniflare R2 bindings; provision a **free-tier Neon `dev` branch** (connection string strictly in git-ignored `venture/product/.dev.vars`) for Phase 2+ so `native-neon` proves real Postgres Forced RLS, `NOBYPASSRLS`, and append-only audit grants against `fake`. Zero PII, zero real `PILOT-01` data — 100% synthetic data (`org_synth_alpha` / `org_synth_beta`).

---

## What I Did

### Phase 1 — Failing Tests First (Zero Worker Implementation Code, Zero Cloud Deploys)
- Read `AGENTS.md`, `step-18-build-the-durable-worker/README.md`, `venture/CLAUDE.md`, `venture/product/CLAUDE.md`, `venture/product/spec.md`, `venture/product/docs/architecture.md`, `venture/product/docs/sessions/template.md`, `venture/ksor/build.lock.json` (20 `stable` admitted rules), and installed `node_modules/@earendil-works/pi-durable/README.md`.
- Created failing tests before writing any Step 18 worker or DSoR implementation code:
  - `venture/product/test/step18-durable-worker.test.ts` — covers one Durable Object per conversation (`company:<companyId>:conversation:<conversationId>`), all 13 failure cases from `venture/product/spec.md`, crash-after-posting idempotency (`api.memo()` + DSoR), two simultaneous messages in one conversation, signed expiring approvals (`approve`, `reject`, `expired`, tampered token, owner self-approval refusal, `$0` hibernation across DO eviction), `record_expense` with R2 receipts (unreadable asks, duplicate hash/tuple flags, KSoR Rule 07 petty-cash tolerance, approval threshold wait, prompt injection treated strictly as data), and admitted-only KSoR rule citations.
  - `venture/product/test/contract/dsor-contract.test.ts` — DSoR Section 21 pipeline tests named after DSoR requirement IDs (`DSOR-PIPE-01` through `DSOR-TENANT-10`) plus shared contract & cross-tenant isolation tests parameterized over both `fake` and `native-neon` adapters.
- Verified `npm run typecheck` passes (`exit 0`, strict mode) and all `39 / 39` new Step 18 tests (`19` worker/spec failure tests + `20` DSoR contract & cross-tenant tests across `fake` and `native-neon`) fail cleanly before any implementation code exists.

---

## Lesson 33.8 Manual Review (Founder Check)
*(To be completed by hand in Phase 6 after implementation.)*

---

## Dr. Gilsdorf Review Rounds
*(To be completed before final Step 18 commit.)*

---

## What I Would Do Differently
*(To be completed at the end of Step 18.)*

---

## Practice Questions (Unassisted)
- **Score:** *(Pending — answer all 10 questions solo before opening `<details>`)*
- **Domains of misses:** *(Pending)*

---

## Reflection
- **What I learned:** *(Pending)*
- **What was hard and how I got past it:** *(Pending)*
- **What I will learn next on my own:** *(Pending)*

---

## Submission Checklist

- [ ] Your fork is synced with the academy repo
- [ ] This step's work is committed in `venture/`, with your notes in `step-18-build-the-durable-worker/NOTES.md`
- [ ] No secrets, no real person's personal details and no customer data are committed
- [ ] The worker runs on Pi Durable with one Durable Object per conversation, named from the company and conversation
- [ ] Every side effect is replay-safe with a saved key, and a test proves a crash after posting never posts twice
- [ ] The approval waits through a signed, expiring link, with tests for approve, reject and expiry
- [ ] You checked the five mistakes of 33.8 yourself, not Claude, and `NOTES.md` records what you found
- [ ] `cost-report.md` prices fifty jobs and compares them with step 13
- [ ] Tools reach the customer's records only through the governed door (DSoR), which records evidence for every action, with native-neon and fake adapters passing one contract test suite
- [ ] The door records every decision before answering (refusals included) and an intent record before every side effect, the audit table can't be updated or deleted by the app, and its tests are named after the DSoR requirements they check
- [ ] An expense told in a message with a receipt is recorded through the door with the receipt as evidence, with tests for an unreadable receipt (it asks), a duplicate (it flags) and an amount over the threshold (it waits for approval)
- [ ] The worker uses only rules `ksor build` admitted, and each decision names the rule document and version it used
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [ ] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [ ] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-18-done` and pushed
