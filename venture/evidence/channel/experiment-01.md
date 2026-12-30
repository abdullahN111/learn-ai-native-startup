# Channel Experiment 01 (`EXP-01`): Partner Pain & Discovery Hook

**Channel:** ACCA / Small-Practice Tax-Adviser Partner Referrals (`acca_partner_referrals`)  
**Motion C Role:** Experiment 1 of 3 — Core Partner Pain / Hook Validation *(pre-committed BEFORE any outreach runs)*  
**Date Planned:** `2026-12-30`  
**Execution Status (`SUBMITTING.md` §4):** **`[ ] Pending` — Plan & pre-committed hypothesis locked; `0` live messages sent under active `$0.00` freeze (zero fabricated results).**

---

## 1. Pre-Committed Hypothesis (Written Before Running)

> **Hypothesis:** Among small Karachi ACCA and tax-adviser practices (`1–5` staff, serving `10–30` cash + mobile-wallet retail SME clients), **year-end cleanup of messy retail client cash/JazzCash/Easypaisa records is a felt bottleneck**, such that personalized no-pitch B2B outreach (with **at most 2 follow-ups**) will convert **at least `30%` to a reply (`>= 5 / 15`)** and **at least `20%` to a completed 15-minute discovery call (`>= 3 / 15`)** within 14 days.

---

## 2. Exact Protocol & Time Window

- **Target Segment & Contact Medium Guardrail (`Q1 & Q3 Option C`):** `karachi_small_acca_practice_10_30_smes` (anonymized IDs `CH-01` to `CH-15` in [`tracker.csv`](tracker.csv); real contact list stored strictly outside Git in the founder's private encrypted folder). Tracked by `cohort` (`cold_fresh` vs. `warm_referral`); cold practices use `public_b2b_email` or `linkedin_dm` only (`warm_intro_whatsapp` is blocked in code `400` unless `hasWarmIntroOrOptIn: true`), and daily draft batches are capped mechanically at `MAX_DAILY_BATCH_SIZE = 10`.
- **Batch Size:** `15` small Karachi ACCA / tax-adviser practices sourced via University of Karachi Commerce alumni intros, LinkedIn Karachi tax-practice listings, and public firm directories.
- **Time Window:** **14 calendar days** (2 weeks from Day 0 initial approved batch).
- **Message Template (Rendered by `src/channel/outreach.ts` for `EXP-01`, Founder-Approved Before Sending):**
  - **Touch 0 (Day 0 — Initial, no pitch):** Bilingual English / Roman Urdu 3-line question asking how much time their practice spends cleaning messy cash/wallet records for retail SME clients before FBR filing, asking for a 15-minute discovery call, with explicit `"Reply 'stop' anytime to opt out"` footer.
  - **Touch 1 (Day 4 — Follow-up 1, `>= 3` days later):** 2-line polite bump.
  - **Touch 2 (Day 11 — Follow-up 2, `>= 7` days after Touch 1):** Final polite close-out — **strict cap of at most 2 follow-ups enforced in code (`MAX_OUTREACH_FOLLOW_UPS = 2`)**.
- **Compliance & Approval Gate:** Every batch is drafted by the `0 4 * * *` Cron drafter in `pending_approval` state (`sentCount === 0`), reviewed by the founder for PECA/PTA/WhatsApp compliance (`complianceChecked: true`), and approved explicitly before manual/API send.
- **Estimated Founder Time Budget:** `~5.0` hours (`PKR 7,500` at locked `PKR 1,500 / hr` rate) + `PKR 0` cash spend.

---

## 3. Confirmation & Refutation Thresholds (Decided in Advance)

| Outcome | Numeric Threshold (`n = 15` practices contacted) | Decision Trigger |
| --- | --- | --- |
| **Confirmed (Strong Hook)** | **`>= 5` replies (`>= 33.3%`)** AND **`>= 3` completed 15-min calls (`>= 20.0%`)** AND `>= 2` practitioners confirm messy retail cash/wallet cleanup costs them real hours | Assign engaged `EXP-01` practices (`cohort: warm_from_exp01`) **strictly alternating 50/50** into **`EXP-02` (Motion A)** vs. **`EXP-03` (Motion B)** alongside matched `cold_fresh` practices (keeping warm/cold sub-cohorts reported separately). |
| **Weak / Adjust Hook** | **`3–4` replies (`20%–26.7%`)** OR **`2` calls (`13.3%`)** | Rewrite opener around the specific pain voiced on the 2 calls before running `EXP-02`/`EXP-03`. |
| **Refuted (Channel Stop Signal)** | **`<= 2` replies (`<= 13.3%`)** OR **`<= 1` call (`<= 6.7%`)** OR **`0` practitioners confirm retail record-cleanup pain** | **Refutes the partner pain hook.** Stop investing in cold Karachi tax-adviser outreach and reassess channel choice in `venture/docs/decision-log.md`. |

---

## 4. Actual Numbers & What We Learned

> **Honest Status (`2026-12-30`):** **`[ ] Pending live execution`** under the active Step 15 / `$0.00` freeze (`SUBMITTING.md` §4). Zero real outreach messages have been sent and zero results are fabricated.

| Metric | Planned Target (`n = 15`) | Actual Result (`2026-12-30`) |
| --- | :---: | :---: |
| First contact (approved Touch 0 sent) | `15` | `0` *(pending)* |
| Follow-up 1 sent (max 2 cap) | `<= 15` | `0` *(pending)* |
| Follow-up 2 sent (final close-out) | `<= 15` | `0` *(pending)* |
| Opt-outs (`"stop"`) | `0` | `0` *(pending)* |
| Replies | `>= 5` (`>= 33.3%`) | `0` *(pending)* |
| Completed 15-min discovery calls | `>= 3` (`>= 20.0%`) | `0` *(pending)* |
| Founder hours spent (`@ PKR 1,500/hr`) | `~5.0 h` | `0.0 h` *(pending)* |
| Cash spend | `PKR 0` | `PKR 0` *(pending)* |

- **What we learned:** *(Pending live execution of `EXP-01`; will be filled strictly from anonymized real call notes and `tracker.csv` counts once executed.)*
