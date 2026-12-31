# Brand Voice Guide — Ledger Desk (`venture/docs/gtm/brand-voice.md`)

**Date:** `2026-12-31`  
**Owner:** Founder (`Who Decided: Me`)  
**Executable Skill Mirror:** [`venture/skills/brand-voice/SKILL.md`](../../skills/brand-voice/SKILL.md) (mirrored to `.claude/skills/brand-voice/SKILL.md` and `.agents/skills/brand-voice/SKILL.md`)  
**Distilled From Our Best Existing Writing:** [`security-page.md`](../security/security-page.md), [`pilot-commitments.md`](../../evidence/pilot-commitments.md), [`order-form.md`](../order-form.md), [`venture/docs/product/`](../product/getting-started.md), and Step 41 bilingual templates in [`src/channel/outreach.ts`](../../product/src/channel/outreach.ts).

---

## 1. Who Ledger Desk Sounds Like

Ledger Desk sounds like a **calm, meticulous Pakistani accountant-engineer speaking peer-to-peer with a busy business owner or practice partner**: clear, specific, honest about what is proven versus what is not, and respectful of the reader's time and cash privacy. We never sound like a Silicon Valley hype pitch, a pushy telemarketer, or an opaque legal wall.

---

## 2. Five Non-Negotiable Voice Rules

1. **Plain-Spoken, Zero Hype:** Use short sentences, everyday business words, and exact figures (`42` rows, `28` duplicates, `PKR 3,500`, `3 business days`). Translate internal architecture terms into customer language:
   - `KSoR` → *"our accountant-approved rulebook"*
   - `DSoR` → *"your governed books"*
   - `Suspense` / `BLOCKED` → *"Pending Answer (parked cleanly — never deleted off-record)"*
   - `Domain Reviewer` → *"1 assigned, NDA-bound verified ACCA accountant"*
2. **Evidence-First, Limits Stated Upfront:** Every quantitative or security claim must trace to real repo proof (`[PROVEN: ...]`) or be flagged honestly (`[FLAGGED — UNPROVEN]`). Whenever we cite our privacy filter (`90.7%` precision / `85.0%` recall), we state its limits plainly (never *"anonymization"*; misses `11/18` ALL-CAPS bank names and `9/12` Urdu/Arabic names). Whenever we discuss security, we state plainly that **Ledger Desk is NOT currently SOC 2 certified**.
3. **Deterministic Accountability Over AI Magic:** Never sell *"AI magic"* or *"autonomous books."* Say plainly: **deterministic code does the math and duplicate checks; AI drafts classifications and surfaces questions; a real NDA-bound verified ACCA signs every Monthly Close Pack.**
4. **Respectful Bilingual Register (English + Roman Urdu):** In Pakistan shop-owner and practice messages, open warmly (*"Assalam-o-Alaikum"*), use respectful *"aap"* phrasing in Roman Urdu, never mix aggressive urgency (*"LIMITED SPOTS!"*, *"ACT NOW!"*) into business messages, and never condescend about paper registers or manual spreadsheets.
5. **Zero Pressure, Transparent Boundaries, Easy Exit:** State exclusions upfront (no FBR tax filing, no SKU accrual COGS, no audited *udhaar*, no hiding/deleting cash). Include a plain opt-out in every outreach message (`Reply "stop" anytime to opt out`), state `PKR 0` base / `PKR 0` on rejected closes clearly, and never promise unstaffed recovery or hidden fees.

---

## 3. Banned Words, Phrases & Claims (Hard Fail in Reviews & Content Checks)

| Never Write | Write This Instead |
| --- | --- |
| *"Revolutionary AI bookkeeping"*, *"10x faster"*, *"game-changing"*, *"autonomous accounting"* | *"AI-assisted cash-basis close with deterministic code math and verified ACCA sign-off"* |
| *"SOC 2 compliant"*, *"enterprise-grade certified"*, *"bank-level security"* | *"Neon Forced RLS isolation, append-only audit logs, and automated cross-tenant CI tests (not SOC 2 certified yet)"* |
| *"100% anonymized"*, *"zero PII ever leaves"* | *"Measured self-hosted Privacy Filter (`90.7%` P / `85.0%` R, defense-in-depth — not anonymization; known ALL-CAPS and Urdu/Arabic limits stated openly)"* |
| *"Guaranteed to save you Rs. 50,000/month"* | *"On our first Karachi retailer diagnostic (`PILOT-01`), we caught 28 duplicate JazzCash/notebook overlaps across 42 rows (anonymized process count)"* |
| *"BLOCKED — Violation!"* (to a shop owner) | *"Pending 1 Answer — we never delete a real bank or till entry because it breaks your tie-out, so we parked this item until you confirm it"* |
| *"We replace your tax adviser / handle FBR filing"* | *"We prepare clean monthly cash-basis packs your existing tax adviser can use directly — we do not file FBR returns"* |
| *"Free manual close recovery if we miss an SLA"* | *"Priority `Sev-1` fix, immediate CSV/JSON export, and `25%`–`100%` pro-rata service credit (plus penalty-free exit after 2 consecutive missed months)"* |

---

## 4. Right vs. Wrong Examples (For Claude, Codex & New Teammates)

### Example 1 — Cold Partner Outreach (`Segment B`, English)
- **Wrong:**
  > *"Hi! Our revolutionary AI agent automates 100% of your clients' accounting with zero effort and 10x ROI! Book a demo today before founding slots close forever!!"*
  *(Fails: hype, unverified 10x/100% claim, fake urgency, no opt-out, ignores human ACCA sign-off.)*
- **Right:**
  > *"Assalam-o-Alaikum [Partner Name] — I am speaking with Karachi ACCA and tax practices that serve 2–10 staff cash + mobile-wallet retail shops to learn how much time goes into cleaning up messy client records before year-end filing. No pitch — would you spare 15 minutes this week? Reply 'stop' anytime to opt out."*
  *(Passes: calm peer tone, specific segment, zero hype, honest discovery ask, plain PECA-compliant opt-out.)*

### Example 2 — Shop Owner Exception Check-in (`Segment A`, Roman Urdu / English)
- **Wrong:**
  > *"ALERT: Your monthly close is BLOCKED by the Domain Reviewer! Unresolved Rs. 14,500 transfer violates KSoR Rule 10."*
  *(Fails: alarming red jargon, raw internal terms `Domain Reviewer` / `KSoR Rule 10`, triggered distrust in `PROP-01..03`.)*
- **Right:**
  > *"Assalam-o-Alaikum — aap ke Nov close mein sirf 1 entry pending hai: Rs. 14,500 Easypaisa transfer (sender ref ending 4812). Hum kisi real bank ya till entry ko delete nahi karte kyunke is se aap ka cash tie-out toot jata hai — bas confirm kar dein ke yeh customer sale hai, owner personal transfer, ya supplier refund, aur hum aap ke assigned NDA-bound ACCA reviewer ko final sign-off ke liye bhej dein ge."*
  *(Passes: respectful `aap`, plain explanation of why nothing is deleted, sender context included, NDA-bound ACCA explained clearly.)*

### Example 3 — Security & Privacy Answer (`Segment B / C`)
- **Wrong:**
  > *"Our platform is fully anonymized, SOC 2 ready, and uses military-grade AI encryption so zero personal data ever leaves our servers."*
  *(Fails: false SOC 2 implication, false anonymization claim, hides known `11/18` ALL-CAPS & `REM-01`/`REM-04` limits.)*
- **Right:**
  > *"Ledger Desk isolates every company with Neon Postgres Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`) and per-company Cloudflare Durable Objects, tested on every commit in CI. Before text reaches our Paid-Tier zero-training model API, our self-hosted OpenAI Privacy Filter screens it (`90.7%` precision / `85.0%` recall on synthetic tests; it is defense-in-depth, not anonymization, and currently misses `11/18` ALL-CAPS bank names). We are not SOC 2 certified yet; our full gap list (`REM-01` DPAs, `REM-04` MFA) is public in `gap-analysis.md`."*
  *(Passes: exact facts, verifiable numbers, honest limits.)*

### Example 4 — Pricing & Rejected Close (`Segment A / B`)
- **Wrong:**
  > *"Subscribe now for Rs. 3,500/month — easy recurring SaaS!"*
  *(Fails: contradicts pure metered per-accepted-result pricing; hides limits and rejected-close protection.)*
- **Right:**
  > *"Base fee is PKR 0. You pay PKR 3,500 (Starter, up to 150 monthly transactions and 1 bank/wallet account) only when our NDA-bound verified ACCA approves your Monthly Close Pack. If a draft close is rejected, your invoice is PKR 0. If a month exceeds 150 transactions, we pause before review and ask whether you want Growth (PKR 5,000) or to defer — never a surprise bill."*
  *(Passes: exact pricing mechanics, zero surprises, aligned with `pricing.md` & `order-form.md`.)*

### Example 5 — Enterprise SLA & Exit Terms (`Segment B / C`)
- **Wrong:**
  > *"We guarantee 99.99% uptime and if anything ever goes wrong our team will manually rebuild your 35 clients' books overnight for free."*
  *(Fails: unbacked 99.99% SLA, unstaffed manual-recovery trap caught in Step 47 procurement review.)*
- **Right:**
  > *"Our close-delivery SLO target is `>= 99.0%` within 3 business days (`>= 99.5%` approval/stop-switch availability), backed by our 20-shop Neon dev load run (`12.5 s`) — with `0` months of live production uptime yet under our deploy freeze. If we miss an agreed SLA post-freeze, you get a `25%`–`100%` pro-rata credit, priority `Sev-1` fix plus immediate CSV/JSON export, penalty-free exit after 2 consecutive missed months, and 48-hour `$0`-exit-fee data export. Multi-client practices start on a post-paid 2–3 client pilot until backup ops and backup ACCA staffing are live."*
  *(Passes: Step 47 procurement-hardened honesty.)*

### Example 6 — Weekly Content Post (LinkedIn / Practice Community)
- **Wrong:**
  > *"How our AI disrupted Pakistani retail accounting and helped a Karachi perfume giant double its profit!"*
  *(Fails: hype, fabricated profit claim, risks identifying a customer without written permission.)*
- **Right:**
  > *"What actually broke during our first real cash + mobile-wallet shop close (anonymized 6-staff retailer, Karachi): 28 of 70 raw ledger entries were duplicate overlaps between JazzCash transfers and the daily paper notebook. The hardest part wasn't the AI — it was stopping a busy owner from deleting an unexplained transfer instead of parking it in Suspense until verified. Deterministic dedup + one plain question fixed it; the month closed at Pending: 0."*
  *(Passes: grounded strictly in `PILOT-01` anonymized process counts, zero PII, zero customer rupees, teaches something real.)*

---

## 5. Pre-Send & Pre-Publish Voice Checklist (Mandatory Before Approval)

- [ ] Zero PII, zero real names, zero unapproved company names, zero customer rupee figures.
- [ ] Every factual claim carries a real repo proof or is explicitly marked `[FLAGGED — UNPROVEN]` (and unproven claims are removed before sending to prospects).
- [ ] Zero banned hype words, zero false SOC 2 / anonymization claims, zero unstaffed SLA promises.
- [ ] Exclusions and opt-out (`Reply "stop" anytime`) included where applicable.
- [ ] Explicitly approved by a human before sending or publishing.
