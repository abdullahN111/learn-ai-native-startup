# Repeatable Acquisition Channel — Ledger Desk (`venture/docs/channel.md`)

**Date:** `2026-12-30`  
**Step:** Step 41 — A Repeatable Channel  
**Single Chosen Channel (`Who Decided: Me`):** **ACCA / Small-Practice Tax-Adviser Partner Referrals (`acca_partner_referrals`)** — executed via **Motion C** (a 3-experiment split test comparing partner pain/hook in `EXP-01`, co-branded **`Practice Wholesale`** at `PKR 1,750/accepted close` in `EXP-02`, and **Zero-Cash-Rev-Share Warm Referral Partner** in `EXP-03`).  
**Operational Status (`SUBMITTING.md` §4):** Pre-execution `$0.00` local mode (Step 15 deploy & live-spend freeze active). Channel strategy, pre-committed experiments, compliance rails, and the Cloudflare Cron approval-gated outreach drafter are complete and verified on 100% synthetic fixtures; **live outreach sends and real experiment results remain honestly `[ ] pending`**.

---

## 1. Why One Channel First (Avoiding the Five-Channels-at-Once Trap)

Running five acquisition channels simultaneously before one works splits founder time (`12–16 hrs/week` per [`founders.md`](founders.md)) and masks whether *any* channel actually converts at positive unit economics. Ledger Desk therefore locks **one measured acquisition channel** first — **ACCA / small-practice tax-adviser partner referrals** — and runs it through **three pre-committed experiments** ([`experiment-01.md`](../evidence/channel/experiment-01.md) through [`experiment-03.md`](../evidence/channel/experiment-03.md)) with explicit numeric confirmation and refutation thresholds before touching a second channel.

---

## 2. Why This Single Channel — Evidence For AND Honest Evidence Against

### Evidence FOR (From Ledger Desk's Own Files)
1. **1-to-1 Karachi shop outreach breaks payback math ([`unit-economics.md`](unit-economics.md) §5 & §7):** Across Steps 12–26, warm 1:1 shop outreach took `~14` founder hours (`PKR 21,000` at `PKR 1,500/hr`) plus `PKR 959.29–1,209.29` free Month-1 diagnostic direct cost = **`PKR 21,959–22,209` full-loaded pro-forma CAC**, requiring **`8.64–9.70 months`** of `PKR 2,290.71–2,540.71` Contribution I just to break even (underwater at 6 months: `0.73×` LTV:CAC) — and cold outreach produced `0` wins.
2. **One-to-many leverage already modeled in [`unit-economics.md`](unit-economics.md) §7.4 & [`pricing.md`](pricing.md) §2:** One small Karachi ACCA/tax practice typically serves `10–30` cash-heavy retail SMEs (fragrance/attar, apparel, general trade). Onboarding `1` partner (`~10` founder hours) that activates `5–10` retail shops compresses founder acquisition time from `14–18h/shop` down to **`2–3h/shop` (`PKR 3,000–4,500/shop`)**.
3. **Moat & margin alignment ([`pricing.md`](pricing.md) §2):** Ledger Desk's core moat is its governed execution loop (KSoR Rules 01–20 + DSoR Section 21 + Forced RLS) paired with `human:expert` ACCA sign-off. Under **`Practice Wholesale` (`PKR 1,750/accepted close`, partner's own ACCA signs `human:expert`)**, Ledger Desk pays `PKR 0` ACCA review cost and holds **`92.8%` Contribution I (`+PKR 1,624.04/close`)** — eliminating our single biggest cost line (`86.9%` of baseline direct cost in `unit-economics.md` §3).
4. **Trust transfer:** In Step 14 (`PROP-02`), shop owners distrusted handing cash/bank records to an unknown external reviewer. An introduction from the shop's own existing tax adviser directly attacks that trust barrier.

### Honest Evidence AGAINST (Conceded From Co-Founder Pushback `2026-12-30`)
1. **`n = 0` real partner interviews to date:** Every assumption behind this channel (`10–30` retail clients per practice, willingness to adopt `Practice Wholesale` or refer shops) is **untested today** (`synthesis-1.md` has `0` tax-adviser calls; `Channel 4` in [`discovery/outreach.md`](discovery/outreach.md) was never executed; even our own advisory ACCA finalist has not yet signed Trigger 4's written paid quote).
2. **Cash-privacy & KSoR Rule 10 incentive clash:** `INT-01` and `INT-02` pay `PKR 0/month` for monthly bookkeeping, `3/3` Step 14 testers (`PROP-01`–`PROP-03`) resisted non-deletable accounting records, and `PILOT-01` showed `0` wages / `0` rent in `Nov 2026` ([`pmf-verdict.md`](pmf-verdict.md)). Small Karachi tax advisers earn annual FBR filing fees and may hesitate to push a strict zero-deletion monthly ledger onto cash-sensitive clients.
3. **Double-conversion & `SEC-02` onboarding friction in Motion A (`Practice Wholesale`):** `PKR 1,750/close` requires converting *both* the firm (passing `verified_reviewers` / `SEC-02` and adopting Ledger Desk) *and* the firm's retail clients before a single rupee clears.
4. **Margin collapse on 25% referral rev-share:** [`pricing.md`](pricing.md) §2 proved that giving a referring practitioner `25%` off `PKR 3,500` while Ledger Desk still pays our ACCA cuts Contribution I to `PKR 1,415.71` and pushes Paid-Pilot break-even from `4` shops to `6` shops — so **25% cash rev-share is explicitly banned**.

### Why Motion C (Unconfounded 50/50 Split Test Across `EXP-01..03`) Resolves This Honestly
Instead of guessing on `n = 0` partner evidence, all three experiments stay strictly inside this **one channel** (`acca_partner_referrals`) while isolating each risk and preventing sample-selection bias:
- **`EXP-01` (Partner Pain / Hook):** Tests whether small Karachi ACCA/tax practices actually feel painful year-end retail cash/wallet cleanup and will book a 15-minute discovery call (`0` product adoption ask).
- **Clean Alternating 50/50 Split (`warm_from_exp01` vs. `cold_fresh` tracked separately):** Both `EXP-01`-engaged practices and fresh cold practices are assigned strictly **alternating 50/50** into `EXP-02` (Motion A) vs. `EXP-03` (Motion B), and reported by `cohort` (`warm_from_exp01` vs. `cold_fresh`) in [`tracker.csv`](../evidence/channel/tracker.csv) so warm-network courtesy bias can never mask a failing cold channel.
- **`EXP-02` (Motion A — `Practice Wholesale` at `PKR 1,750/close`):** Requires a **concrete behavioral milestone within 21 days** (ACCA credentials submitted for `SEC-02` `verified_reviewers` + onboarding call or `1` client test pack scheduled/handed over — never just a verbal/WhatsApp `"Agreed"`).
- **`EXP-03` (Motion B — Zero-Cash-Rev-Share Warm Referral Partner):** Requires **actual 3-way warm intro messages sent** (not *"I'll introduce you later"*) to Ledger Desk's `PKR 3,500–5,000` service in exchange for clean FBR-ready year-end cash summaries (zero firm software setup, zero 25% rev-share).

---

## 3. Channels Explicitly Rejected / Deferred for Step 41

| Channel | Why Rejected or Deferred Now (From Our Own Files) | When to Revisit |
| --- | --- | --- |
| **Direct 1:1 Karachi shop outreach (WhatsApp / warm referrals / walk-ins)** | Only channel with prior shop conversations (`INT-01..02`, `PROP-01..03`, `PILOT-01`), **but** `0` cold wins, `PKR 0` cleared cash, and `PKR 21,959` pro-forma full-loaded CAC (`8.64–9.70 mo` payback, `0.73×` 6m LTV:CAC in `unit-economics.md` §5). Cannot scale solo founder hours at `PKR 3,500/mo`. | Keep strictly for higher-ARPU Growth (`PKR 5,000+`) or UAE/UK SMEs (`$300–$800/mo` bookkeeper replacement). |
| **Claude Connectors Directory & ChatGPT Apps Directory (Step 40)** | Listing packages built in [`distribution.md`](distribution.md), **but** `0/6` observed Karachi shops use Claude/ChatGPT connectors, and both directories are **hard-blocked on live HTTPS `/mcp` deploy** under the Step 15 freeze plus 4–8 week review queues. | Activate immediately once Step 15 deploy freeze lifts; track directory CAC side-by-side against partner CAC. |
| **Local retailers' association / bazaar trade community** | `0` association contacts made (`vertical-decision.md` Test 5 = `1`), home-based remote operating constraint paused physical bazaar walk-ins, and targets the same `PKR 0/mo` DIY resistance. | Revisit only if a partner or `PILOT-01` provides a direct officer introduction. |
| **Incumbent accounting marketplaces (QuickBooks Online / Xero App Store — PPP Piggyback)** | `0/6` observed Karachi shops run QBO or Xero (`vertical-decision.md` §6); external DSoR adapters are scheduled for Step 45. | Revisit in Step 45 when QBO/Xero adapters pass sandbox contract tests & vendor app review (tracked as PPP marketplace CAC vs. direct/partner CAC per [`docs/piggyback-protocol-pivot.md`](../../docs/piggyback-protocol-pivot.md)). |

---

## 4. Scheduled Outreach Architecture & Compliance Rules

### Technical Mechanism (`venture/product/src/channel/outreach.ts` + `0 4 * * *` Cron Trigger)
- Extends Ledger Desk's existing daily **`0 4 * * *` Cloudflare Cron Trigger** ([`wrangler.jsonc`](../product/wrangler.jsonc)) via per-company `PlatformControlDO` storage (`_channel_prospects`, `_channel_outreach_batches`) and authenticated owner-only `/api/v1/channel/outreach/*` endpoints:
  1. **Zero-PII anonymized tracker:** Strict Zod `.strict()` schema + fail-closed regex guard rejects unexpected contact keys, emails, Pakistani/international phone numbers, CNICs, `@handles`, social profile URLs, and personal contact disclosures (`400`, zero rows persisted). Real contact lists stay strictly **outside Git** in an encrypted private folder ([`docs/privacy-and-evidence.md`](../../docs/privacy-and-evidence.md)).
  2. **Draft-only Cron schedule (zero automatic sends):** Running the daily Cron or `POST /api/v1/channel/outreach/cron/draft` creates an idempotent batch (`outreach:<orgId>:<channel>:<exp>:<isoDate>`) in `pending_approval` state with **`sentCount === 0`**. Calling `/send` before explicit founder approval fails closed (`409 APPROVAL_REQUIRED`).
  3. **Founder approval + replay-safe dispatch:** Only the authenticated `owner` can approve (`POST .../approve` with `approved: true` AND `complianceChecked: true`); replaying `/send` on an already-dispatched batch returns `duplicate: true` without re-sending or double-incrementing `followUpCount`.
  4. **Hard max-2-follow-up cap & code-enforced compliance rails:** Touch 0 (Day 0 initial) → Touch 1 (Follow-up 1, `>= 3` days later) → Touch 2 (Follow-up 2 final polite close-out, `>= 7` days after Touch 1). Any 3rd follow-up is **mechanically rejected** (`MAX_FOLLOWUPS_EXCEEDED`), any `opted_out` prospect is permanently excluded, **`contactMedium: 'warm_intro_whatsapp'` without `hasWarmIntroOrOptIn: true` fails closed (`400`)**, and `/channel/cron/draft` enforces **`MAX_DAILY_BATCH_SIZE = 10`** so low-volume PTA/PECA discipline is guaranteed in code (not prose alone).

### Country Unsolicited-Message & Anti-Spam Compliance Checklist (Must Verify Before Any Live Send)
- **Pakistan (Primary Target — Karachi ACCA & Tax Practices):**
  - **PECA 2016 (Prevention of Electronic Crimes Act, Section 25 — Spamming):** Prohibits transmitting harmful, fraudulent, misleading, or unsolicited electronic communications without an opt-out mechanism or continuing to message after an opt-out request. Every Ledger Desk template includes a plain-English / Roman Urdu **`Reply "stop" anytime to opt out`** line, and `opted_out = true` permanently blocks future drafts in code.
  - **PTA (Pakistan Telecommunication Authority) Unsolicited Commercial Communication / DND rules:** Never send bulk automated SMS or unsolicited robocalls; restrict outreach to low-volume, personalized 1-to-1 professional B2B inquiries to publicly listed practice contacts or warm alumni/referral introductions, capped at **2 follow-ups max**.
  - **WhatsApp Business Messaging Policy:** Never send cold promotional blasts over WhatsApp Business API without verified opt-in; use LinkedIn/email/warm referral introduction first, or initiate 1-to-1 WhatsApp only after a warm intro or explicit consent, honoring `"stop"` immediately.
- **Cross-Border Expansion (Deferred to Step 45 — UAE / UK):**
  - **UAE (TDRA Telemarketing & Unsolicited Electronic Communications Regulations):** Check TDRA consent/DNCR rules before contacting UAE accounting firms.
  - **UK (PECR & UK GDPR):** Corporate B2B emails carry strict identification and opt-out rules; sole traders/partnerships are treated like individuals and require opt-in consent.
- **Legal Check Reminder:** Confirm Pakistan PECA Section 25 / PTA commercial-message boundaries with a qualified local lawyer alongside Step 24/33's `privacy-notice.md` review before lifting the freeze for live outreach.
