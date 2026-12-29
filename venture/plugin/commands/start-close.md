---
name: start-close
description: Start a governed Monthly Close Pack run on Ledger Desk's server (subject to server-side paid check, tier gate, and DSoR controls).
argument-hint: "[YYYY-MM]"
---

Initiate a governed cash-basis monthly close for the requested month (`YYYY-MM`) strictly through Ledger Desk's remote MCP server.

1. Confirm with the user that their complete month-end bank/wallet statement rows and cash/notebook entries for `<YYYY-MM>` are ready (and opening/closing balances are provided). If the shop owner has not formatted statements yet, guide them to hand over their bank/Easypaisa statement PDFs and daily cash notebook photos through Ledger Desk's WhatsApp or web intake first — do **not** invent, estimate, or fabricate statement rows. (Ledger Desk's included NDA-bound ACCA reviewer reviews the prepared close before any pack is released.)
2. Call the Ledger Desk MCP tool `start_close` with `{ "month": "<YYYY-MM>", "batch": { ... } }`.
3. Server-side paid check & boundaries ("Free door, paid work"):
   - All close deduplication, tie-out checks, tier gating, and ACCA sign-off orchestration execute strictly on Ledger Desk's server — never attempt to reconcile statements, compute close packs, or approve a close locally inside the chat.
   - If the server returns a billing/payment error (`unpaid`, `past_due`, `suspended`, or over quota), do **no** local fallback work. Show the exact `/billing/pay` URL returned by the server (via MCP URL-mode elicitation or plain-text fallback) so the owner can settle outside chat. Never ask for card or bank credentials inside chat.
   - If the server pauses at the Starter → Growth tier gate (`> 150` transactions or `> 1` account), show the server's two plain options (approve Growth tier or defer this month's close — never drop real transactions).
4. Once `start_close` succeeds, summarize the server-returned close status (`awaiting_owner`, `awaiting_acca`, or `blocked_*`) and next action (e.g., `/open-questions <YYYY-MM>`).
