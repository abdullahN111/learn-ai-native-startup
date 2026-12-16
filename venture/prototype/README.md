# Ledger Desk — Step 14 Prototype Prop (`venture/prototype/`)

A lightweight, throwaway Idea-stage prop for **one core interaction** (`venture/docs/solution-concept.md`):
1. A 3-item mobile WhatsApp-style month-end check-in (unmatched Easypaisa / bank transfer, unlabelled cash outflow / personal draw, and daily till variance above KSoR Rule 11's `Rs. 500/day` threshold).
2. An immediate 1-page cash-basis **Monthly Close Pack** reflecting the owner's answers, showing live **Suspense / Blocked** status if business cash is withheld or left unresolved, and displaying explicit Day-1 scope boundaries (*No FBR tax filing · No SKU stock counts · No audited udhaar*).

> **Synthetic data only:** All numbers belong to a fictional 5-staff fragrance shop (*Zaytoon Fragrance House — Nov 2026*). Zero sign-in, zero database, zero external API calls, zero real customer data.

---

## How to Run It

No install, no build step, and no internet connection required:

### Option 1 — Open Directly in Any Browser (Fastest)
Double-click `venture/prototype/index.html` (or open it directly in Chrome, Edge, Safari, or Firefox).

### Option 2 — Serve Locally for Remote Screen-Share or Phone Testing
From the repo root in PowerShell:

```powershell
npx --yes serve venture/prototype -l 4173
```

Then open `http://localhost:4173` in your browser (or share your browser window during a WhatsApp / Zoom call).

---

## How to Run a Session (Watch, Don't Pitch)

1. Open with your Step 11 consent script (`venture/docs/discovery/consent.md`).
2. Hand them the screen (or share the browser tab) on **Tab 1: WhatsApp Check-In** and give one prompt:
   > *"Imagine this just arrived on your WhatsApp on the 2nd of the month for your shop. Do what you'd normally do."*
3. Stay quiet while they tap through the 3 items and inspect **Tab 2: 1-Page Close Pack**. Record **what they did** separately from **what they said** in raw notes outside Git.
4. **Post-task behavioral ask (kept outside the prop UI on purpose):** After they finish inspecting the pack, ask directly:
   > *"Knowing we do NOT file FBR taxes, do NOT track SKU stock, and do NOT audit udhaar—and that we need complete business bank/cash records—would you share 1 redacted month of your shop's records this week for a PKR 3,500/month Founding Pilot?"*
5. Click **Reset** before the next session.

---

## What This Prop Leaves Out on Purpose

- Sign-in, user accounts, database (Neon), and cloud deployment
- Live WhatsApp Cloud API, OCR, and LLM calls
- Bank PDF / receipt file upload pipeline
- Multi-month history, charts, and drill-down ledgers
- Any clickable in-app `PKR 3,500/month` sign-up or payment button (tested live after the task so zero-cost clicks are not mistaken for willingness to pay)
- FBR tax filing, SKU accrual COGS, and audited *udhaar* ledgers (explicitly excluded on Day 1)
