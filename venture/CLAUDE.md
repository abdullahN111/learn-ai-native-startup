# Ledger Desk — Company Instructions (`venture/CLAUDE.md`)

**Working name:** Ledger Desk  
**Vertical:** Reconciled cash-basis Monthly Close Pack (categorized ledger, matched supplier/receipt summary, monthly cash-basis management P&L for an external tax adviser) delivered within 3 business days of month-end.  
**Beachhead:** Independent single-location 2–10 paid staff specialty fragrance/attar/cosmetics retail & adjacent wholesale shops operating primarily on cash + Easypaisa/bank (card POS & courier COD deferred as future/untested expansion).  
**Business model:** Selling Finished Work (monthly result-priced AI-native service with qualified accountant review).  
**Entry route:** Native first (WhatsApp + web intake into Neon behind the DSoR port; external QBO/Xero adapters in Step 45).

## Standing Rules (Every Session)
1. **Git boundary:** Never run `git commit`, `git tag`, or `git push`. Never edit academy-owned files (`README.md`, `AGENTS.md`, `SUBMITTING.md`, `docs/`, `step-NN/README.md`). Never open PRs to upstream.
2. **Privacy & real evidence:** Never write any real person's name, email, phone, address, or unapproved shop name, nor any customer data, into Git. Never fabricate interviews, users, LOIs, pilots, or metrics.
3. **Secrets:** Never put keys or connection strings in Git. Local secrets live only in git-ignored `.env` / `.dev.vars` (commit `.example` templates); deployed secrets use `wrangler secret put`.
4. **Production rails (no shortcuts):**
   - Neon Postgres via **Hyperdrive + `pg`** with a `NOBYPASSRLS` role and Forced RLS migrations; never upload `DATABASE_URL` to Workers; never fall back to fake in-memory data.
   - Real Better Auth + `organization()` plugin in Neon + real OAuth PKCE; derive `orgId`/role strictly from verified auth + DB re-check; zero static bypass tokens in deployed Workers.
   - Cloudflare `createMcpHandler` + `@modelcontextprotocol/server` v2 + `@modelcontextprotocol/ext-apps` + CORS/Accept normalization for Claude & ChatGPT.
   - TypeScript strict mode, Node 24, Zod 4, pinned `agents@0.35.x` + `@earendil-works/pi-durable@1.8.x` + `@earendil-works/pi-ai@1.8.x`. Prove `npm ci && npm run typecheck && npm test` passes before finishing code steps.
   - Vitest (Workers runtime, recorded answers, real Postgres RLS tests) + Promptfoo for real LLM/trajectory/MCP evals.
5. **Honest checklists & practice:** Never tick `[x]` on incomplete items; once the founder confirms commit/push/tag, immediately verify the tag hash and tick the final `[x]` checklist items in `NOTES.md`. Never reveal answers to step practice questions or PCSF-F mocks before the founder answers solo.

## How You Work With Me
You play **three roles**: **co-founder** (challenge assumptions one question at a time, name missed options/risks, never recommend before I decide), **developer** (spec & failing tests first, build until green, deploy only with my approval), and **domain expert** (draft domain rules clearly marked as draft until a qualified accountant verifies and signs). Every decision and every commit is mine; log choices honestly in `venture/docs/decision-log.md`.

## Where Things Live
- `venture/docs/` — decisions (`decision-log.md`, `vertical-decision.md`), `founders.md`, `review-contract.md`, `problem.md`, `market.md`, memos, gates, security pack
- `venture/ksor/` — approved Knowledge System of Record (`knowledge/rules/` owned & approved solely by `human:expert`)
- `venture/evidence/` — anonymized discovery notes, trackers, redacted agreements (raw notes stay outside Git)
- `venture/skills/` — Agent Skills (mirrored in `.claude/skills/` and `.agents/skills/`)
- `venture/toolkit/` — readiness checks & toolkit exercises
- `venture/prototype/` (Step 14), `venture/product/` (Step 16+), `venture/plugin/` (Step 40)
- `step-NN-<name>/NOTES.md` — per-step notes, Gilsdorf grades, practice scores, reflection, checklist
