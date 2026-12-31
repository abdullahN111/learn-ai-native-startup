# Step 48: Build Go-to-Market — Notes

**Done when:** Step 48 is done when `venture/docs/gtm/{segments,messages,brand-voice,sales-playbook,pipeline-report}.md`, the mirrored `brand-voice` Agent Skill, and `src/gtm/` (multi-segment draft-only outreach, claim-proof-checked weekly content pipeline, and Monday weekly pipeline & CAC-vs-Step-41 report wired to Cron + one-shot runner) are complete and verified by failing-first Vitest contract + Workers tests at `$0.00`, wired into CI with `privacy-check` clean and First Salesperson Day 1 co-founder rehearsal logged — keeping live outreach sends, live published content, and live multi-segment revenue/CAC honestly `[ ]` pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-31`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real contact details / real company names / customer data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 48 commits land on feature branch `step-48-build-go-to-market` and merge via PR once hosted CI is green.
- **Verified Pre-Step Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git branch --show-current`: `main` *(founder creates/switches to `step-48-build-go-to-market` before committing Phase 1)*
  - `git log -1 --oneline --decorate`: `b0c3a48 (HEAD -> main, tag: step-47-done, origin/main, origin/HEAD) Merge pull request #20 from abdullahN111/step-47-enterprise-ready`
  - Latest tag: `step-47-done` confirmed directly on `b0c3a48`
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into Step 48's Feature Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-47-enterprise-ready/NOTES.md`](../step-47-enterprise-ready/NOTES.md) citing `PR #20 / b0c3a48 / step-47-done`, while keeping carried-forward Step 24–47 live/external gates honestly `[ ]` pending.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 48 live outreach sends to real prospects, live published weekly content, and live multi-segment revenue / measured CAC — **`[ ] pending`** under `$0.00` deploy & live-spend freeze.
  - Carried forward: Step 24–47 live/external gates remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-31`, `Who Decided: Me`)

Logged FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, First Salesperson Day 1 rehearsal, or any `src/` edits:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Decision — 3 Market Segments & Anti-Expansion Sequencing *(Founder Call First)*** | Define 3 segments in `venture/docs/gtm/segments.md`: **Segment A (Proven-Path Beachhead / Proof Wedge):** independent `2–10` staff cash + mobile-wallet specialty retail/fragrance shops (`Starter` `PKR 3,500` / `Growth` `PKR 5,000`, `PILOT-01` proof `42` rows / `28` duplicates caught / `Pending: 0`, `PKR 0` cleared yet); **Segment B (Primary Channel / Step 47 Account 1):** multi-client Karachi/Pakistan ACCA & small-practice tax-adviser firms (`Practice Wholesale` `PKR 1,750/accepted close` at `92.8%` Contrib I, `n = 0` partner calls yet, flagged `UNPROVEN / PENDING EXP-01..03`); **Segment C (Option i — Post-Freeze PPP Expansion / Step 47 Account 3):** UAE / UK QBO-backed SMEs (`25–100` staff, aligned with Step 45 `qbo` adapter, flagged `UNPROVEN / POST-FREEZE PPP EXPANSION`, `$0` spend until Step 41 clears). Keep active outbound locked to **Segment B (`acca_partner_referrals`)** first, Segment A strictly warm/proof-wedge, and Segment C at **`$0` spend** until it has proof and beats Step 41 baseline. |
| **2** | **Brand Voice & Dual Skill Mirroring** | Distill `venture/docs/gtm/brand-voice.md` from our best existing writing (plain-spoken, evidence-first, honest about limits/exclusions, respectful bilingual English + Roman Urdu, zero hype/jargon, never claiming SOC 2 or anonymization) and mirror `venture/skills/brand-voice/SKILL.md` identically to `.claude/skills/brand-voice/SKILL.md` and `.agents/skills/brand-voice/SKILL.md`. |
| **3** | **Storage & Schedule Architecture (Zero New SQL Migrations)** | Keep Step 48's multi-segment draft-only outreach, weekly claim-proof-checked content pipeline, and Monday weekly pipeline-by-segment/stage & CAC-vs-Step-41 report inside per-company **`PlatformControlDO`** (`src/gtm/` + `/api/v1/gtm/*`, wired into existing `0 4 * * *` daily & `0 3 * * 1` Monday Cron triggers) with **zero new SQL migrations** at `$0.00` local mode. |
| **4** | **Sales Playbook Deal Stages & Commercial Guardrails** | 5-stage playbook (`First Contact → Discovery / Qualification → Sandbox Demo org_ledger_desk_sandbox / 20-Line Sample Preview → Diagnostic Close PKR 1,500 credit / free capped at 2 founding shops → Signed Order Form & Cleared First Paid Close`) with hard disqualifiers (refuses complete records / asks to hide cash per KSoR Rule 10, requires FBR filing / SKU COGS / on-prem / CMEK) and Step 47 commercial rails (2–3 client post-paid practice pilot, no unstaffed manual-recovery promise, 48-hour exit portability, `REM-01`/`REM-03`/`REM-04` freeze gates). |
| **5** | **Branch & 3-Phase Plan** | Feature branch `step-48-build-go-to-market`: Phase 1 = housekeeping + decision log + `venture/docs/gtm/{segments,messages,brand-voice,sales-playbook}.md` + mirrored `brand-voice` skill + failing-first Vitest contract & Workers tests (zero `src/` edits, zero migrations); Phase 2 = `src/gtm/` + Cron + one-shot runner producing `pipeline-report.md` + CI; Phase 3 = First Salesperson Day 1 co-founder rehearsal + Dr. Gilsdorf audit + founder solo closeout. |

---

## Phase 1 Summary — Housekeeping, Decision Log, GTM Docs, Mirrored `brand-voice` Skill & Failing-First Tests (`2026-12-31`, Zero `src/` Edits, Zero Migrations)

- Folded Step 47's final 2 `[x]` commit/tag boxes into [`step-47-enterprise-ready/NOTES.md`](../step-47-enterprise-ready/NOTES.md) (`PR #20` / `b0c3a48` / `step-47-done`), keeping carried-forward Step 24–47 live/external gates honestly `[ ]` pending.
- Logged all 5 Step 48 Locked Founder Decisions (`Who Decided: Me`) FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, First Salesperson Day 1 rehearsal, or any `src/` edits.
- Authored all 4 Phase 1 GTM documents in `venture/docs/gtm/` (100% anonymized IDs & size bands, zero PII, zero real names, zero customer financial totals):
  - [`venture/docs/gtm/segments.md`](../venture/docs/gtm/segments.md) — 3 locked segments (`seg_pk_ind_retail` warm/proof-wedge, `seg_pk_acca_practices` active first via Step 41 Motion C, `seg_uae_uk_qbo_smes` held at `$0` spend until proof + beating Step 41 baseline) with size, buyer, proof, contribution, and anti-expansion rules.
  - [`venture/docs/gtm/messages.md`](../venture/docs/gtm/messages.md) — 12 audience message cards (Buyers, Users, Partners, Investors × all 3 segments) quoting anonymized interview/prototype lines (`INT-01..02`, `PROP-01..03`, `PILOT-01`), plus Master Claim-to-Proof Audit Table (`CLM-01..11`) tagging every claim `[PROVEN: ...]` or `[FLAGGED — UNPROVEN]`.
  - [`venture/docs/gtm/brand-voice.md`](../venture/docs/gtm/brand-voice.md) — 5 plain-spoken, evidence-first, respectful bilingual voice rules, banned-phrase table, 6 Right vs. Wrong examples, and pre-send/pre-publish checklist.
  - [`venture/docs/gtm/sales-playbook.md`](../venture/docs/gtm/sales-playbook.md) — 5-stage deal progression (First Contact → Discovery/Qualification → Sandbox Demo `org_ledger_desk_sandbox` / 20-Line Preview → Diagnostic Close `PKR 1,500` credit / 2–3 client post-paid practice pilot → Signed Order Form & Cleared First Paid Close), 5 hard disqualifiers (KSoR Rule 10, FBR/SKU, on-prem/CMEK, 25% rev-share, premature 35-client rollout), and 10 real objections with honest answers.
- Authored and byte-identically mirrored the `brand-voice` Agent Skill across [`venture/skills/brand-voice/SKILL.md`](../venture/skills/brand-voice/SKILL.md), [`.claude/skills/brand-voice/SKILL.md`](../.claude/skills/brand-voice/SKILL.md), and [`.agents/skills/brand-voice/SKILL.md`](../.agents/skills/brand-voice/SKILL.md).
- Wrote failing-first contract suite [`venture/product/test/contract/step48-gtm-pipeline.contract.test.ts`](../venture/product/test/contract/step48-gtm-pipeline.contract.test.ts) (`GTM-CONTRACT-01..06`) and failing-first Cloudflare Workers suite [`venture/product/test/channel/step48-gtm-pipeline.workers.test.ts`](../venture/product/test/channel/step48-gtm-pipeline.workers.test.ts) (`GTM-WORKER-01..06`) with **zero `src/` edits, zero `vitest.config.ts` edits, zero `package.json` edits, and zero SQL migrations**.
- **Verified Phase 1 Checks (`2026-12-31`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step48-gtm-pipeline.contract.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `GTM-CONTRACT-01` missing Phase 2 `pipeline-report.md`; `GTM-CONTRACT-02..04` missing `src/gtm/index.ts`; `GTM-CONTRACT-05` unwired `/api/v1/gtm/*` in `src/index.ts`; `GTM-CONTRACT-06` missing `report:gtm-pipeline` script & CI wiring)**
  - `npm --prefix venture/product run test -- --project workers test/channel/step48-gtm-pipeline.workers.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `GTM-WORKER-01..06` returning `404` on unimplemented `/api/v1/gtm/*` routes, with Better Auth synthetic org setup passing cleanly)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `12` scanned files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
  - `git status -sb`: **PASS (`0` `src/` edits, `0` academy-owned edits, `0` `package.json` edits, `0` SQL migrations created/run)**

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `b0c3a48`, `step-47-done` tagged)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-48-build-go-to-market/NOTES.md` *(Phase 1 in progress on `step-48-build-go-to-market`)*
- [ ] No secrets, no real person's personal details and no customer data are committed *(to verify via `privacy-check` and diff review)*
- [ ] Segments, messages for each audience, a brand voice skill and a sales playbook in `venture/docs/gtm/` *(Phase 1 authored; Phase 2 & 3 pending)*
- [ ] A content and outbound pipeline on a schedule, with every message to a real person approved by you *(Phase 2 implementation pending; live sends `[ ] pending` under freeze)*
- [ ] A weekly pipeline report by segment and stage, with CAC by channel against step 41 *(Phase 2 implementation & one-shot run pending; live multi-segment CAC `[ ] pending` under freeze)*
- [ ] No prospect's or customer's personal details in Git, no company named without written permission, and outreach follows the unsolicited-message rules where you and your prospects live ([privacy and evidence](../docs/privacy-and-evidence.md))
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Phase 3 pending)*
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(Founder solo Phase 3 pending)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 48 Decisions 1–5 logged `2026-12-31`, `Who Decided: Me`)*
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own *(Founder solo Phase 3 pending)*
- [ ] Tagged `step-48-done` and pushed *(held until PR merges green on protected `main`)*
