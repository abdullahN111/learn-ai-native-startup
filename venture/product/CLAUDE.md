# Ledger Desk Product Instructions (`venture/product/CLAUDE.md`)

This file governs all code, tests, evals, and configuration inside `venture/product/`. It extends `venture/CLAUDE.md` and the root `AGENTS.md`.

## Pinned Versions (Do Not Upgrade Without Explicit Founder Approval)

- **Node:** `24.x` (`strict` TypeScript everywhere; Zod `4.x` for all tool inputs, outputs, structured results, and API bodies)
- **`agents`:** `~0.35.0` (`0.35.x` — first release supporting Pi Durable `1.8.x`)
- **`@earendil-works/pi-durable`:** `~1.8.0` (`1.8.x` — SQLite schema migrations are one-way; never upgrade across Pi minors without testing on a branch and dev Durable Object first)
- **`@earendil-works/pi-ai`:** `~1.8.0` (`1.8.x`)
- **`@openai/agents`:** `~0.23.0` (`0.23.x` — Step 16 fair-comparison harness)

## Mandatory Engineering Rules

1. **Read installed docs first — never guess an API.** Before writing or editing code that calls Pi Durable, Cloudflare `agents`, or `@openai/agents`, read `node_modules/@earendil-works/pi-durable/README.md` (and the installed package type definitions/READMEs for `agents` and `@openai/agents`). Pi Durable is experimental and changes between minor releases.
2. **Spec and failing tests come first.** Follow Part IV's build method: `spec.md` and the failing tests are written and committed by the founder before implementation code is added. Never edit a failing test to make broken code pass.
3. **Replay-safe side effects.** Any tool with a side effect must persist its idempotency key with `api.memo()` (or equivalent durable intent record) *before* making the outside call.
4. **No keys, PII, or customer data in Git.** Local secrets live only in git-ignored `.dev.vars` (commit `.dev.vars.example` placeholders only); deployed secrets use `wrangler secret put`. All automated tests use 100% synthetic shop data and recorded model answers—zero live API keys in Vitest.
5. **Multi-tenancy & DSoR boundary (from Steps 17–20 on).** The customer's company (`orgId`) and role always come from verified auth + database re-check, never from tool input or model output. Customer books and records stay behind `src/dsor/` ports; tools never query Neon or vendor APIs directly.
6. **Deterministic money & KSoR rules.** Deduplication and cash-basis sums run in deterministic TypeScript, never LLM mental math. Operating expenses remain strictly separated from non-operating outflows (Owner Drawings, Own-Account RAAST transfers), and unresolved items remain disclosed as `"Pending N Answer(s) Before Final Sign-Off (Held in Suspense)"` (KSoR Rules 05, 06, 09, 10).
7. **Verification gate.** Prove `npm run typecheck && npm test` passes locally before finishing any code step.
8. **Git boundary.** Never run `git commit`, `git tag`, or `git push`. Ask the founder before creating any cloud resource (Neon project/branch, Cloudflare deploy, Hyperdrive) or running paid live LLM evals.

## Step 16 Lasting Technical Lessons (Carry Into Steps 17–18)

- **Pi Durable `onWake` vs. Vitest alarms:** Omitting `onWake` lets in-process `setTimeout` drive short retries locally, **but** production Durable Objects (Step 18+) must wire `onWake` to `ctx.storage.setAlarm()` + `deleteAlarm()` when idle so human waits hibernate at `$0` (use `runDurableObjectAlarm()` in Vitest).
- **Chord `tx.doc()` overlay lifetime:** Always read plain values out of `tx.doc(UsageDoc, ...)` *inside* `root.commit(async (tx) => ...)`; reading the returned proxy after commit settles throws `TypeError: Cannot use a settled overlay`.
- **Per-model thinking config:** Do not hardcode `thinkingLevel: 'minimal'` across Gemini models (`gemini-3.7/3.8-flash` reject `MINIMAL` with HTTP `400`); configure thinking level per model ID.
- **Strip test-only hooks before deploy:** Remove `simulateCrashAfterTool` from HTTP `AskRequestSchema` before any staging/production deploy in Steps 18–20.
- **No free-tier LLM keys on real customer data:** Google Free Tier allows product-improvement data use; real `PILOT-01`+ data requires Paid Tier billing (`Used to improve our products: No`) or strict redaction outside model context.
