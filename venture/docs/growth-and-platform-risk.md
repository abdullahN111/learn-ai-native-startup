# Growth Loops, Network Effects & Platform Cut-Off Test — Ledger Desk (`venture/docs/growth-and-platform-risk.md`)

**Step:** Step 45 — Your Moat  
**Date:** `2026-12-30`  
**Founder Pre-Draft Guesses Logged First (`step-45-your-moat/NOTES.md` & `decision-log.md`):**
- *Claimed growth loop:* ACCA/tax-adviser practices receiving `close.ready_to_sign` webhooks refer additional cash-heavy SME clients (plus per-shop tenant-isolated learning; **zero network effect yet**).
- *Platform least willing to lose:* **WhatsApp Business Cloud API** (primary Karachi shop intake & Suspense check-in channel).

---

## Part 1: Growth Loops and Network Effects (Measured Honestly Today)

| Loop Claimed | Exact Steps in the Loop | Measure That Shows It Turning | Honest Value Today *(From Our Data)* | Status & Constraints |
| --- | --- | --- | --- | --- |
| **1. ACCA / Tax-Adviser Partner Referral Loop** *(Primary hypothesized acquisition loop, Step 41)* | 1. Shop closes cleanly on Ledger Desk → `close.ready_to_sign` webhook fires to the shop's ACCA/tax adviser.<br>2. Adviser reviews reconciled pack + Exception Summary in `< 35 min` (clean FBR-ready cash totals).<br>3. Adviser invites/refers 2–5 other messy cash+Easypaisa retail clients (`Practice Wholesale` or zero-rev-share warm referral). | **Share of new paying SMEs referred by existing ACCA/tax-adviser partners** (`referred_new_shops / total_new_shops`) and **active shops per partner**. | **`0%` (`0` referred shops; `0` live partner firms)** — `EXP-01..03` are pre-execution under the Step 15 deploy freeze (`venture/docs/channel.md`). | **Hypothesis — unproven.** Must clear Step 41's unconfounded 50/50 split test (`EXP-01..03`) once freeze lifts. |
| **2. Per-Shop Tenant-Isolated Learning Loop** *(Product retention loop, Steps 43–44)* | 1. Shop owner answers Suspense check-ins & ACCA logs structured `decisionReason` corrections.<br>2. Weekly `DreamWorkflow` proposes lessons strictly inside that company's Forced-RLS walls (`FLOW-15`/`FLOW-14` masked).<br>3. Held-out Evaluation Gate + volume-tiered canary promotes winning release → fewer questions & lower cost on next month's close. | **Month-over-month Verified Autonomy Rate delta** and **cost per assignment reduction** per company. | **Synthetic (`N = 60`):** `66.67% → 90.00%` (`+23.33` pts) and `$0.0420 → $0.0219/assignment` (`-47.98%`) in `learning-report.md`.<br>**Live production:** **`Pending`** (`0` live production months completed). | **Strictly tenant-scoped:** Never pools Company A's records with Company B's. Only de-identified, `human:expert`-approved KSoR drafts ever become shared knowledge ([`docs/piggyback-protocol-pivot.md`](../../docs/piggyback-protocol-pivot.md#what-the-worker-may-learn-and-what-it-may-not)). |
| **3. AI App Directory & Incumbent Marketplace Discovery Loop** *(Step 40 & Step 45 PPP)* | 1. Active users install Ledger Desk via Claude/ChatGPT directories or QuickBooks App Store.<br>2. Verified usage & reviews lift listing visibility → organic inbound installs. | **Organic directory/marketplace installs per month** and **directory CAC vs. partner CAC**. | **`0` installs (`pending`)** — Claude/ChatGPT listings and Intuit QuickBooks App Store review are blocked until live HTTPS deploy lifts the freeze. | **Not active yet.** Secondary to ACCA partner channel in Pakistan (`0/6` Karachi shops use MCP/QBO today). |

### Honest Network Effect Verdict: **None Yet (`0` Network Effects Today)**
- **Do we have a network effect today?** **No — zero network effect exists yet.** Adding Shop #2 does not automatically make Ledger Desk more valuable to Shop #1 because customer books and company memories are strictly isolated by tenant walls (Forced RLS + `org:<orgId>:...`) and can never be pooled.
- **What could create a weak indirect/data-governance effect later (without violating privacy)?** Only when patterns observed across dozens of closes are **de-identified outside tenant data**, drafted as general accounting rules, and **explicitly approved by `human:expert`** into the shared KSoR (`venture/ksor/`) + edge-case suite (`test/edge-cases/`). Even then, that is a **domain-expertise compounding loop**, not a true two-sided network effect. A true network effect would only emerge later if a multi-sided ACCA practice directory matched verified SMEs to available verified reviewers on Ledger Desk — which is explicitly **not built today**.

---

## Part 2: The Platform Cut-Off Test — Losing WhatsApp Business Cloud API

**Scenario:** Tomorrow morning, Meta suspends Ledger Desk's **WhatsApp Business Cloud API** app (policy dispute, template rejection, or sudden account ban).

### Four Questions Answered From Our Own Data
1. **Can the product still run? (Which hosts, adapters, and accounts are ours?)**
   - **Yes — 100% of the core still runs on owned accounts.** Our Cloudflare Worker, Pi Durable Objects, Workflows, Neon Postgres (`native-neon` + `qbo` DSoR port), Cloudflare R2 receipts bucket, Better Auth sign-in, `/mcp` server (Claude/ChatGPT face), and `/api/v1/` Public API + Accountant `close.ready_to_sign` webhooks all run on Ledger Desk's own Cloudflare and Neon accounts with zero Meta dependency.
   - **What breaks immediately:** Automated WhatsApp receipt intake (`POST /channels/whatsapp`) and one-tap WhatsApp `"Pending N Answer"` owner check-ins stop working.
2. **Can we legally reach our customers?**
   - **Yes — we own the contact list, sign-in identity, and billing relationship.** Every shop signs up with a Better Auth email/session on Ledger Desk's own domain, holds a direct written pilot/service agreement (`order-form.md`, `pilot-terms.md`), and is billed directly by Ledger Desk (local bank/Easypaisa transfer in PK; Stripe for international) — never through Meta. We retain legal permission to contact customers via email, signed web approval links, SMS/direct phone call, or their ACCA adviser.
3. **What share of revenue would survive after 30 and 90 days?**
   - **Current live revenue baseline:** `PKR 0` today (under Step 15 freeze).
   - **Honest risk projection for Karachi 2–10 staff retail shops (once live):** Because Karachi shop owners live on WhatsApp and resist web logins (`PROP-01`–`03`), losing WhatsApp would cause **severe intake friction**: we estimate **`~65%–75%` revenue survival at Day 30** (active monthly closes completed via mobile signed web links sent by SMS/email or through the shop's ACCA partner) dropping to **`~40%–55%` at Day 90** unless WhatsApp access is restored or an alternative mobile-web/SMS upload link matches WhatsApp's 30-second slip-photo convenience.
   - **Contrast with future UAE/UK QBO + MCP customers:** **`~90%–100%` survival** at Days 30 and 90, because those segments operate via QBO adapter, email/web portal, Accountant webhooks, and Claude/ChatGPT MCP rather than WhatsApp.
4. **What would we do in Week 1? (Day-1 No-Login Karachi Backup Intake SLA — Phase 3 Q2 Option C):**
   - **Day 1 (Zero-Password Mobile Fallback):** Flip per-company WhatsApp cut-off (`PUT /api/v1/settings/channel-cutoff` -> `disabled: true`, mechanically returning `503 CHANNEL_CUTOFF_ACTIVE` on `POST /channels/whatsapp` strictly for that company) and immediately send two zero-login, zero-app-download backup links via **SMS (and email where on file)**:
     1. A **single-use, time-bounded magic-link mobile upload / voice-note page** where the phone-only shop owner taps once, snaps a receipt photo or types/speaks a line, and hits submit without logging in;
     2. A **direct Easypaisa / bank PDF statement drop link** for month-end bulk uploads.
   - **Days 2–3:** Pair the magic-link uploaders with a **weekly 10-minute check-in call during Week 1** for active pilot shops while WhatsApp remediation runs, keeping owner effort close to WhatsApp without stalling monthly close.
   - **Days 4–7:** Appeal Meta suspension with documented PECA/WhatsApp opt-in audit logs (`whatsapp_links` + `channel.md` opt-in proofs) and keep the SMS/email magic-link channel permanently warm as a non-Meta redundancy rail (tracked separately from PPP accounting-incumbent triggers).

### Local Staging Cut-Off Rehearsal Result (`MOAT-WORKER-06`, Phase 3 Q2 Option C Hardened, `2026-12-30`, `$0.00`)
- **Rehearsal Executed:** In `venture/product/test/moat/moat-and-integrations.workers.test.ts` (`MOAT-WORKER-06`), we linked verified synthetic WhatsApp numbers for both Company A and Company B, toggled **`PUT /api/v1/settings/channel-cutoff`** (`platform: "whatsapp", disabled: true`) strictly for Company A, and verified four live end-to-end assertions:
  1. Company A's signed inbound Meta webhook (`POST /channels/whatsapp`) failed closed with **`503 CHANNEL_CUTOFF_ACTIVE`** (`directChannelAvailable: true`, `backupIntakePath: 'sms_email_magic_link_and_statement_drop'`);
  2. Company B's signed inbound WhatsApp webhook simultaneously succeeded (**`200 OK`**), proving cut-off isolation is strictly per-company;
  3. Company A posted a **real direct-channel expense (`PKR 4,750.00`)** via `POST /api/v1/expenses` while WhatsApp was cut off;
  4. `GET /api/v1/integrations/accountant/close-packs/2026-11` computed and returned **live exact-PKR totals (`cashOutPkr: "4750.00"`, `netCashFlowPkr: "-4750.00"`, `entryCount: 1`)** directly from `OrgProcessStoreDO` (zero hardcoded zeros) with KSoR citations and `signOffRequiredBy: "human:expert"`.
- **What Worked:** Per-company WhatsApp cut-off enforcement (`503`), cross-tenant WhatsApp continuity for unaffected shops, direct-channel expense posting, and live exact-PKR accountant close-pack export all passed cleanly.
- **What Still Needs Real-World Proof Post-Freeze:** The hosted SMS/email magic-link mobile uploader UI needs live field timing with `PILOT-01` once the Step 15 deploy freeze lifts to confirm submission friction stays close to WhatsApp.
