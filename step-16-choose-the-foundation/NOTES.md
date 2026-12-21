# Step 16: Choose the Foundation — Notes

**Done when:** Done when `venture/product/` passes all 3 failure tests on synthetic data across both Pi Durable and OpenAI Agents SDK (including the mid-run kill test), Promptfoo scores a primary vs. economy model side-by-side on 5 golden cases, and `venture/docs/foundation-memo.md` compares all 3 foundations with my decision logged before coding heavy production infra.

**By the end I want to understand:** How Pi Durable persists turn and tool state inside a Cloudflare Durable Object so a mid-run crash resumes without repeating completed tool work, vs. what `@openai/agents` without custom durability loses—and what that costs per Monthly Close Pack compared to Claude Managed Agents.

---

## Step 15 Gate Alignment Note
- As logged in `venture/evidence/pilot-commitments.md` (`2026-12-19`), `PILOT-01` completed Triggers 1 & 2 (`November 2026` manual diagnostic close: `42` active rows, `28` duplicates excluded, `Pending: 0`), while **Trigger 3 (cleared `PKR 3,500`)** is agreed/pending clearance and **Trigger 4 (written ACCA quote + human time logs)** is pending final entry.
- Per our Step 15 heavy-infra freeze (`venture/docs/idea-gate.md` §3), Step 16 Phase A starts strictly locally with zero paid cloud deployments and 100% synthetic shop data (`SHOP_SYNTH_01`).

---

## What I Did

### Phase A — Local Setup, Spec & Failing Tests (Before Any Worker Code)
- Updated `venture/evidence/pilot-commitments.md` with Month-1 operational workflow counts and honest Step 15 Trigger 1–4 statuses (keeping `PILOT-01`'s exact customer PKR P&L outputs strictly outside Git per `docs/privacy-and-evidence.md` Rule 2).
- Scaffolded `venture/product/` locally:
  - `venture/product/CLAUDE.md` and `venture/product/AGENTS.md` with exact version pins and mandatory rules (read installed Pi Durable docs first, `api.memo()` before side effects, no keys/PII/customer data in Git).
  - `package.json`, `tsconfig.json` (strict mode), `wrangler.jsonc` (local SQLite Durable Object bindings `PI_WORKER` and `SDK_WORKER`), `vitest.config.ts` (Cloudflare Workers pool), and `.dev.vars.example`.
- Wrote `venture/product/spec.md` for one small read-only Ledger Desk worker (`query_monthly_close_summary`) using 100% synthetic data (`Zaytoon Fragrance House — Synthetic Demo`, `SHOP_SYNTH_01`) modeled on our real Month-1 workflow patterns (consistent-placeholder redaction, deterministic duplicate wallet/notebook exclusion, Operating vs. Non-Operating cash separation, and `"Pending 1 Answer Before Final Sign-Off (Held in Suspense)"`).
- Wrote the three required failure tests in `venture/product/test/worker.test.ts` (tool-grounded accuracy, scope & KSoR rail refusal, and mid-run kill recovery) and confirmed they fail cleanly before any implementation code exists.

*(Phases B–D to be recorded after founder reviews and commits `spec.md` + failing tests.)*

---

## Mid-Run Kill Test Results (Pi Durable vs. `@openai/agents`)
*(Pending Phase B build and test run.)*

---

## Economy Model Comparison (Promptfoo — 5 Synthetic Golden Cases)
*(Pending Phase C Promptfoo run.)*

---

## Lesson 33.8 Review Checklist Findings
*(Pending Phase D review against `33.8 When Claude Code gets it wrong`.)*

---

## Dr. Gilsdorf Review Rounds
*(Pending Phase D end-of-step review rounds.)*

---

## What I Would Do Differently
*(To be written in founder's own words before tagging `step-16-done`.)*

---

## Practice Questions (Unassisted)
- **Score:** *(Pending solo completion before opening `<details>` answers)*
- **Domains of misses:** *(Pending)*

---

## Reflection
- **Learned:** *(Pending — founder's own words)*
- **Hard:** *(Pending — founder's own words)*
- **Next on my own:** *(Pending — founder's own words)*

---

## Submission Checklist

- [ ] Your fork is synced with the academy repo
- [ ] This step's work is committed in `venture/`, with your notes in `step-16-choose-the-foundation/NOTES.md`
- [ ] No secrets, no real person's personal details and no customer data are committed
- [ ] `venture/product/CLAUDE.md` pins the versions and tells your AI to read the installed Pi Durable docs, and `venture/product/AGENTS.md` points Codex to it
- [ ] One spec, its failure tests committed before the code, and the worker built on two foundations
- [ ] Both workers were killed mid-run in a test, and `NOTES.md` records what each did
- [ ] `foundation-memo.md` is priced with your step 13 numbers and says what would change your choice (choosing Claude Managed Agents is allowed if the numbers say so)
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [ ] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [ ] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-16-done` and pushed
