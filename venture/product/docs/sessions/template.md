# AI Session Template — Ledger Desk (`venture/product/docs/sessions/template.md`)

Start every coding or architecture session inside `venture/product/` from files, never from memory of an earlier chat. Copy the block below into `log.md` when starting a session and fill in the closing section before you review the diff and commit in GitHub Desktop.

---

## Before Writing Any Code (Read First)

1. `AGENTS.md` (academy rails and "Who decides")
2. `venture/CLAUDE.md` (company standing rules, vertical, entry route, privacy rail)
3. `venture/product/CLAUDE.md` (Slice A architecture, pinned versions, Step 16 lessons, "Never" list)
4. `venture/product/docs/architecture.md` (4-layer & 6-layer map, KSoR / SSoR / DSoR boundaries)
5. `venture/product/spec.md` (current Slice A spec and failure cases)
6. `venture/docs/scope.md` (in-scope vs. excluded features and the 4-gate evidence rule)
7. `venture/docs/decision-log.md` (latest founder decisions & active triggers)
8. If touching Pi Durable or Cloudflare `agents`: read `node_modules/@earendil-works/pi-durable/README.md` and installed `.d.ts` files first — never guess an API.

---

## Session Entry Block (Copy Into `log.md`)

```markdown
### Session YYYY-MM-DD — Step NN: <Short Goal>
- **AI Tool & Mode:** Claude Code / Codex · Branch: `<branch>`
- **Files Read First:** `venture/product/CLAUDE.md`, `architecture.md`, `spec.md`, `scope.md` (+ installed package docs if applicable)
- **Goal:** <One sentence describing the exact behaviour or test target for this session>
- **Done When:** <Observable test/check condition — e.g. failing tests committed first, then `npm run typecheck && npm test` green>
- **Scope & Rail Check:**
  - Fits Slice A / `venture/docs/scope.md`? (Yes / Refused under evidence rule)
  - Touches customer records strictly via `src/dsor/` + verified `orgId` + Forced RLS? (Yes / N/A)
  - Zero PII, zero secrets, zero real `PILOT-01` financials in repo? (Yes)
- **What Changed:**
  - `<file path>` — <1-line summary>
- **Tests & Evals Run:**
  - `npm run typecheck`: PASS / FAIL
  - `npm test`: <N passed / M failed>
  - `npm run eval` *(if applicable)*: <eval ID & pass rate>
- **Decisions Made (Logged in `venture/docs/decision-log.md`?):**
  - <Decision + Who Decided, or "None">
- **Open Issues / Next Session Hand-Off:**
  - <Anything deferred or needing founder approval>
```
