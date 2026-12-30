# Channel Experiment 02 (`EXP-02`): Motion A — Practice Wholesale (`PKR 1,750/Close`, Partner ACCA Signs `human:expert`)

**Channel:** ACCA / Small-Practice Tax-Adviser Partner Referrals (`acca_partner_referrals`)  
**Motion C Role:** Experiment 2 of 3 — Testing **Motion A (`Practice Wholesale`)** *(pre-committed BEFORE any outreach runs)*  
**Date Planned:** `2026-12-30`  
**Execution Status (`SUBMITTING.md` §4):** **`[ ] Pending` — Plan & pre-committed hypothesis locked; `0` live messages sent under active `$0.00` freeze (zero fabricated results).**

---

## 1. Pre-Committed Hypothesis (Written Before Running)

> **Hypothesis:** Small Karachi ACCA practices that already maintain monthly or quarterly bookkeeping retainers for retail SMEs will adopt Ledger Desk as a co-branded back-office close engine at **`PKR 1,750` per ACCA-accepted close** (`PKR 0` base, `PKR 0` on rejected drafts, partner's own ACCA verified via `SEC-02` `verified_reviewers` and signing `human:expert`), such that **at least `2` of `10` contacted practices (`>= 20%`)** complete a **concrete behavioral onboarding milestone within 21 days** — submitting ACCA credential details for `SEC-02` `verified_reviewers` verification **AND** scheduling the onboarding call or handing over `1` redacted/client test pack (never counting a bare WhatsApp `"Agreed"`).

---

## 2. Exact Protocol & Time Window

- **Target Segment & Unconfounded Alternating 50/50 Split (Phase 3 Q1 Option C):** `karachi_small_acca_practice_monthly_clients` (anonymized IDs `CH-16` to `CH-25` in [`tracker.csv`](tracker.csv); real contact details stay strictly outside Git). To prevent warm-lead selection bias against `EXP-03`, every `EXP-01` engaged practice (`cohort: warm_from_exp01`) and every fresh cold practice (`cohort: cold_fresh`) is assigned **strictly alternating 50/50** between `EXP-02` and `EXP-03`, and both sub-cohorts are reported separately below so warm-network courtesy bias can never mask a failing cold channel.
- **Batch Size:** `10` Karachi ACCA/CA practices (matched warm/cold mix with `EXP-03`).
- **Contact Medium Guardrail (`Q3 Option C`):** Cold prospects use `public_b2b_email` or `linkedin_dm` only; `warm_intro_whatsapp` is blocked in code (`400`) unless `hasWarmIntroOrOptIn: true`; daily draft batches are capped mechanically at `MAX_DAILY_BATCH_SIZE = 10`.
- **Time Window:** **21 calendar days** (3 weeks from Day 0 initial approved batch, covering demo walkthrough + `SEC-02` reviewer verification check).
- **Offer Tested (`pricing.md` §2 `practice_wholesale`):**
  - `PKR 0` monthly fixed base fee; **`PKR 1,750` per accepted monthly close** (`<= 400` transactions, `<= 2` bank/wallet accounts).
  - Partner's own qualified ACCA passes Ledger Desk's `SEC-02` `verified_reviewers` onboarding check and holds `human:expert` sign-off authority (leaving Ledger Desk at `92.8%` Contribution I = `+PKR 1,624.04/close`).
  - Zero deletions / zero off-record exclusions disclosed upfront (KSoR Rule 10 non-negotiable).
- **Outreach Cadence & Compliance Gate:** Drafted by `src/channel/outreach.ts` (`EXP-02` template) via `0 4 * * *` Cron in `pending_approval` state (`sentCount === 0`), founder-approved with PECA/PTA/WhatsApp compliance attestation, capped mechanically at **at most 2 follow-ups** (Day 4 & Day 11).
- **Estimated Founder Time Budget:** `~8.0` hours (`PKR 12,000` at locked `PKR 1,500 / hr` rate) + `PKR 0` cash spend.

---

## 3. Confirmation & Refutation Thresholds (Decided in Advance)

| Outcome | Numeric Threshold (`n = 10` practices contacted) | Decision Trigger |
| --- | --- | --- |
| **Confirmed (Motion A Wins)** | **`>= 2` practices (`>= 20%`)** complete concrete behavioral steps within 21 days (**ACCA credentials submitted for `SEC-02` verification + onboarding call or `1` client test pack scheduled/handed over** — never a bare `"Agreed"`; at least `1` from `cold_fresh` to prove repeatability beyond warm contacts) | Double down on **Motion A (`Practice Wholesale`)** as Ledger Desk's primary scalable partner motion (`92.8%` Contrib I), targeting **`>= 4–5` paying shops per onboarded partner** to clear `3×` full-loaded LTV:CAC (`funnel.md` §3B). |
| **Partial Signal (Friction on `SEC-02` or Software Adoption)** | **`1` practice (`10%`)** agrees, OR `>= 3` practices want clean client packs **without** putting their own ACCA into Ledger Desk's workflow | Compare head-to-head against **`EXP-03` (Motion B)**; if practices refuse software adoption / `SEC-02`, drop Motion A and standardize on Motion B (or direct Growth). |
| **Refuted (Motion A Fails)** | **`0` practices (`0%`)** commit to `SEC-02` verification + pilot close within 21 days | **Refutes Motion A (`Practice Wholesale`)** for Karachi small practices; stop pitching co-branded firm adoption here and evaluate `EXP-03` results. |

---

## 4. Actual Numbers & What We Learned

> **Honest Status (`2026-12-30`):** **`[ ] Pending live execution`** under the active Step 15 / `$0.00` freeze (`SUBMITTING.md` §4). Zero real outreach messages have been sent and zero results are fabricated.

| Metric | Planned Target (`n = 10`) | `warm_from_exp01` Actual | `cold_fresh` Actual | Total Actual (`2026-12-30`) |
| --- | :---: | :---: | :---: | :---: |
| First contact (approved Touch 0 sent) | `10` | `0` | `0` | `0` *(pending)* |
| Replies | `>= 3` (`>= 30%`) | `0` | `0` | `0` *(pending)* |
| Walkthrough calls completed | `>= 2` (`>= 20%`) | `0` | `0` | `0` *(pending)* |
| Behavioral `SEC-02` credentials + test pack/onboarding scheduled | `>= 2` (`>= 20%`) | `0` | `0` | `0` *(pending)* |
| Paying wholesale shops won | `>= 2` | `0` | `0` | `0` *(pending)* |
| Founder hours spent (`@ PKR 1,500/hr`, outreach + onboarding) | `~8.0 h` outreach (+ `10h`/partner onboarding) | `0.0 h` | `0.0 h` | `0.0 h` *(pending)* |
| Cash spend | `PKR 0` | `PKR 0` | `PKR 0` | `PKR 0` *(pending)* |

- **What we learned:** *(Pending live execution of `EXP-02`; will be filled strictly from real anonymized tracker counts and partner call notes once executed.)*
