---
name: brand-voice
description: Applies Ledger Desk's plain-spoken, evidence-first, bilingual (English + respectful Roman Urdu) brand voice and claim-proof discipline when drafting customer outreach, weekly content, sales replies, or product/security copy. Use ONLY when drafting or reviewing external-facing Ledger Desk copy (messages, content posts, buyer emails, demo scripts, playbook replies); do NOT use for writing TypeScript code, SQL migrations, or raw interview debriefs.
---

# Ledger Desk Brand Voice Skill

Draft or review external-facing Ledger Desk copy so it matches `venture/docs/gtm/brand-voice.md`, `venture/docs/gtm/messages.md`, and `docs/privacy-and-evidence.md`.

## Mandatory Rules (Fail Closed)
1. **Zero PII & Zero Unapproved Names:** Never include any real person's name, email, phone number, CNIC, social handle, unapproved shop/company name, or customer rupee totals. Refer to proof strictly by anonymized ID and size band (e.g., `PILOT-01`, 6-staff Karachi retailer).
2. **Claim-Proof Discipline (Step 48 Gate):** Tag or verify every factual claim against committed repo evidence (`[PROVEN: PILOT-01]`, `[PROVEN: CI-CODE]`, `[PROVEN: STEP31-EVAL]`, `[PROVEN: STEP35-LOAD]`). Flag every unproven claim as `[FLAGGED — UNPROVEN]` and never present an unproven claim as a proven result in prospect-facing copy.
3. **Plain-Spoken, Zero Hype:** Avoid buzzwords (`revolutionary`, `10x`, `game-changing`, `autonomous magic`, `bank-level security`, `military-grade`, `100% anonymized`). Translate internal jargon:
   - `KSoR` → "accountant-approved rulebook"
   - `DSoR` → "governed books"
   - `Suspense` / `BLOCKED` → "Pending Answer (parked cleanly — never deleted off-record)"
   - `Domain Reviewer` → "1 assigned, NDA-bound verified ACCA accountant"
4. **Honest Limits Upfront:**
   - Always state plainly that Ledger Desk is **not currently SOC 2 certified** whenever security certification arises.
   - Whenever citing the self-hosted Privacy Filter (`90.7%` precision / `85.0%` recall, `0/18` shop-name false positives), state that it is **defense-in-depth (not anonymization)** and currently misses `11/18` ALL-CAPS bank names and `9/12` Urdu/Arabic names.
   - State Day-1 exclusions clearly when pitching (no FBR tax filing, no SKU accrual COGS, no audited *udhaar*, no hiding/deleting cash).
   - Never promise unstaffed free manual close recovery or immediate 35-client enterprise onboarding before backup ops and backup ACCA staffing are live.
5. **Respectful Bilingual Tone & Compliance:**
   - Open Pakistan outreach respectfully (`Assalam-o-Alaikum`; use respectful `aap` register in Roman Urdu).
   - Include a plain opt-out (`Reply "stop" anytime to opt out`) in every outreach message.
   - Hold every generated message or content draft in `pending_approval` — never instruct or trigger an unapproved external send or publish.

## Output Format
When drafting or rewriting copy:
1. Produce the clean draft in Ledger Desk's voice (English or respectful Roman Urdu as requested).
2. Append a compact **Claim-Proof Check** listing every factual claim used and its `[PROVEN: ...]` source or `[FLAGGED — UNPROVEN]` flag.
3. End with `Status: pending_approval — human review required before sending or publishing.`
