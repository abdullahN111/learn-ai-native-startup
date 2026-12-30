# Two-Week Founder Time Audit — Ledger Desk (`venture/docs/operations/founder-audit.md`)

**Audit Window:** Two weeks (`14 days`, Steps 39–41 baseline) · **Total Founder Hours:** **`~28 hours` (`~14 hr/wk`, inside [`founders.md`](../founders.md)'s `12–16 hr/wk` cap)** · **Privacy:** 100% anonymized (zero real names, emails, phones, or customer data).

---

## 1. Two-Week Audit Sorted Into Automate, Delegate & Founder-Only

| # | Work Category (2-Week Actuals, Steps 39–41) | 2-Wk Hrs | Bucket | Exact Mechanism / Owner & Reason |
| :-: | --- | :-: | :---: | --- |
| **1a** | Routine feature boilerplate, test scaffolding, & repetitive CI/typecheck runs | `5.0 h` | **Automate** | **Spec + AI Developer + CI:** Require [`spec-template.md`](spec-template.md) first so Claude Code / Codex executes tests-first in fewer rounds; GitHub Actions (`ci.yml`) gates every PR automatically. |
| **1b** | Architecture scope, failure-case sign-off & final PR diff acceptance | `3.0 h` | **Founder-only** | Human-in-the-loop accountability (`AGENTS.md` / `SUBMITTING.md`): founder owns product scope, security boundaries, and every commit/merge on protected `main`. |
| **2a** | Dependency audits (`npm audit`), `privacy-check.mjs`, `.dev.vars` checks & nightly regression runs | `3.0 h` | **Automate** | **CI & Pre-PR Rules:** `ci.yml` runs `npm audit --omit=dev`, `typecheck`, `ksor:check`, Forced-RLS contract tests, Workers tests, and deterministic evals automatically on every PR. |
| **2b** | Ad-hoc bug triage & deciding what to fix first during debugging | `3.0 h` | **Automate (by Rule)** | **Written Rule ([`bug-triage.md`](bug-triage.md)):** Incoming defects route automatically by `Sev-0`..`Sev-3` impact/SLA rules (cross-tenant always `Sev-0` + `GlobalCoordinatorDO` stop) instead of ad-hoc founder judgment. |
| **3a** | Manual weekly metrics, contribution, & funnel/CAC assembly across scripts/docs | `2.5 h` | **Automate** | **Cloudflare Cron Trigger (`"0 3 * * 1"`, Monday 08:00 PKT):** [`src/operations/weekly-brief.ts`](../../product/src/operations/weekly-brief.ts) compiles Forced-RLS `usage`, Step 36 contribution, Step 41 funnel/CAC, biggest mover, and threshold alerts automatically with zero manual prompts. |
| **3b** | Trust/privacy wording, directory listing positioning & compliance sign-off | `2.5 h` | **Founder-only** *(+ Lawyer Delegate)* | Commercial promises and legal attestations stay founder-approved (with Pakistan PECA/DPA/terms delegated to a qualified local lawyer before live launch). |
| **4a** | Strategy, pricing floors, stage-gate verdicts (`launch-gate.md`) & co-founder challenge calls | `4.0 h` | **Founder-only** | Core company direction (Launch Gate `Stay in Launch`, channel bet, pricing floors) can never be delegated to an AI worker. |
| **5a** | Routine accounting treatment checks, KSoR rule approval & Monthly Close Pack sign-off | `1.5 h` | **Delegate** | **ACCA Domain Reviewer (`human:expert`):** Batched mid-week review window (`1–2 hr/wk`, [`cadence.md`](cadence.md)); strict accounting veto stays with qualified ACCA per [`review-contract.md`](../review-contract.md). |
| **5b** | Partner discovery calls, pilot relationship management & manual offline redaction checks | `1.5 h` | **Founder-only** *(Automate Intake Post-Freeze)* | Direct partner/customer trust stays founder-only during Launch; statement redaction & completeness checks shift to the Step 31 Privacy Filter + guided intake workflow once the deploy freeze lifts. |
| **6a** | Manual outreach drafting, follow-up date tracking & opt-out compliance enforcement | `1.0 h` | **Automate** | **Cron Schedule + Code Rules:** Step 41 `"0 4 * * *"` Cron drafts approval-gated batches (`MAX_DAILY_BATCH_SIZE = 10`, hard `max 2 follow-ups`, zero-PII & WhatsApp opt-in guards); founder only reviews & approves. |
| **6b** | Manual branch cut, diff review, commit, PR merge & `step-NN-done` tagging | `1.0 h` | **Founder-only** | Mandatory human-in-the-loop Git boundary (`venture/CLAUDE.md` §1); stays fast (`~30 min/wk`) once CI and `privacy-check` automate verification. |

### Time Reallocation Summary (`28.0 hrs` / 2 Weeks = `14.0 hr/wk`)

| Bucket | 2-Week Hours | Share | Weekly Target Post-Step 42 |
| --- | :-: | :-: | --- |
| **Automate** (Cron briefs, Cron outreach drafts, `spec-template.md`, `bug-triage.md`, CI/audit/privacy rules) | **`14.5 h`** | **`51.8%`** | Shifts to workers, Cron schedules & CI (`~1.5 h/wk` founder oversight → saves **`~5.75 hr/wk`**) |
| **Delegate** (ACCA Domain Reviewer `human:expert` batched review + lawyer legal review) | **`1.5 h`** | **`5.4%`** | Stays batched in `1–2 hr/wk` ACCA window (zero ad-hoc founder ping-pong) |
| **Founder-only** (Strategy, stage gates, customer/partner calls, final diff/PR/release approval) | **`12.0 h`** | **`42.8%`** | Protected `~6.0 hr/wk` high-leverage founder focus + freed hours redirected to real `EXP-01..03` partner calls post-freeze |

---

## 2. Co-Founder Challenge on "Founder-Only" Items

Challenged every item initially treated as founder-only to strip away habit-driven bottlenecks:
1. **Challenged: "Manually checking weekly metrics, cost spikes & funnel drops."** → *Moved to **Automate**.* A Cron Trigger (`"0 3 * * 1"`) reading Forced-RLS `usage`, contribution, and funnel snapshots catches every breach (`> 35 min` ACCA, `> PKR 380.60/close`, `< 99%` close SLA, `n = 0` CAC) deterministically every Monday without founder effort.
2. **Challenged: "Deciding severity and response order for every incoming bug."** → *Moved to **Automate by Rule**.* [`bug-triage.md`](bug-triage.md) turns severity, owner, and SLA into an explicit decision tree so routine `Sev-2`/`Sev-3` items never interrupt sprint focus while `Sev-0` cross-tenant leaks immediately trigger `GlobalCoordinatorDO` stop.
3. **Challenged: "Sending short ad-hoc prompts to Claude Code / Codex and debugging missed edge cases."** → *Moved to **Automate via `spec-template.md`**.* Writing one 1-page spec with failure cases, tenant impact, and cost impact up front cuts rework loops and prevents scope creep that violates [`scope.md`](../scope.md) §3.
4. **Defended as genuinely Founder-only:** Stage-gate verdicts (`Stay in Launch`), pricing/channel bets, live customer/partner calls, and final Git diff/PR/deploy sign-off — because no written rule or AI may fabricate commercial conviction or take legal/financial accountability for production releases.

---

## 3. Decisions Delegated to Written Rules & Code (Phase 3 Q1 Option C)

Three recurring decisions from this week are permanently handed off so they never wait for a founder ruling again:

| # | Recurring Decision Removed From Founder Queue | Written Rule / Automated Owner | Escalation Boundary |
| :-: | --- | --- | --- |
| **1** | **Transitive `npm audit` high/critical overrides** (e.g., `tar <= 8.2.0`) | Any non-breaking patch/minor `overrides` bump that passes `typecheck` + `npm audit --omit=dev` + existing tests is applied automatically. | Escalate to founder only on breaking major bumps. |
| **2** | **Pre-PR test selection, `privacy-check.mjs` & `.dev.vars` checks** | Always run the affected contract/Workers suites + `privacy-check --working-tree` + `git ls-files venture/product/.dev.vars` automatically before every PR; never hand-pick suites. | Escalate only on a failing test, privacy finding, or tracked secret. |
| **3** | **Routine `Sev-2`/`Sev-3` triage & Monday WoW metric delta formatting** | [`bug-triage.md`](bug-triage.md) routes `Sev-2`/`Sev-3` directly to next sprint/backlog (zero mid-sprint interruptions); `PlatformControlDO` hydrates prior ISO week + `_channel_prospects`/`_routing_events` and computes `biggestMover` unattended every Monday `08:00 PKT`. | Escalate only on `Sev-0`/`Sev-1` alerts or breach flags. |

---

## 4. What I Stopped Doing Myself (Named for Launch Gate & Defence 6)

1. **Stopped assembling weekly metrics, unit-economics, and funnel reports by hand** — replaced by the scheduled Monday `08:00 PKT` Weekly Metrics Brief (`"0 3 * * 1"` Cron + [`src/operations/weekly-brief.ts`](../../product/src/operations/weekly-brief.ts) with unattended `PlatformControlDO` hydration from prior week + `_channel_prospects` + `_routing_events`).
2. **Stopped handing unspec'd feature requests to coding agents** — every feature now passes [`spec-template.md`](spec-template.md) first (proven this week with [`specs/weekly-metrics-brief.md`](specs/weekly-metrics-brief.md)).
3. **Stopped ad-hoc bug prioritization, manual pre-PR suite selection, and manual follow-up tracking** — replaced by [`bug-triage.md`](bug-triage.md) + `triageBugReport()`, standard pre-PR CI/privacy rules, and Step 41's approval-gated `"0 4 * * *"` outreach drafter (`MAX_OUTREACH_FOLLOW_UPS = 2`, `MAX_DAILY_BATCH_SIZE = 10`).
