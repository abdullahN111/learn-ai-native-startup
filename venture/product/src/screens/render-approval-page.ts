/**
 * Face 1 Signed Approval Link HTML Renderer — One Screen, Two Faces (Step 22).
 *
 * Uses `renderToStaticMarkup` on the EXACT SAME React `ReviewScreen` component
 * (`src/screens/ReviewScreen.tsx`) that renders inside Claude & ChatGPT (`ui://`).
 *
 * Security rails:
 * - React escapes all customer data (`supplier`, `note`, `suggestedAnswer`) as text;
 *   HTML/script payloads in customer records NEVER execute.
 * - Any serialized config JSON escapes `<`, `>`, `&`, `/` (`\u003c`, etc.).
 * - Progressive enhancement script submits `{ token, decision, note }` to
 *   `/api/v1/approvals/:approvalId/respond` with `credentials: 'same-origin'`
 *   (still verified server-side by Better Auth + live DB role + named reviewer + snapshot hash).
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReviewScreenView, type DraftEditMap } from './ReviewScreen.js';
import { REVIEW_SCREEN_CSS } from './styles.js';
import type { ReviewScreenPayload } from './types.js';

function escapeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function renderSignedApprovalHtmlPage(params: {
  readonly data: ReviewScreenPayload;
  readonly approvalId: string;
  readonly token: string;
}): string {
  const endpoint = `/api/v1/approvals/${encodeURIComponent(params.approvalId)}/respond`;
  const edits: DraftEditMap = {};
  for (const [k, v] of Object.entries(params.data.draft.items)) {
    edits[k] = { mode: v.mode, answer: v.answer };
  }
  const markup = renderToStaticMarkup(
    React.createElement(ReviewScreenView, {
      data: params.data,
      edits,
      reviewerNote: '',
      statusMessage: '',
      busy: false,
      approvalFormAction: {
        endpoint,
        token: params.token,
      },
    }),
  );

  const clientConfigJson = escapeJsonForScript({
    endpoint,
    token: params.token,
  });

  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>Ledger Desk — Monthly Close Review (${params.data.month})</title>`,
    `<style>${REVIEW_SCREEN_CSS}</style>`,
    '</head>',
    '<body>',
    markup,
    '<script type="module">',
    `const cfg = ${clientConfigJson};`,
    'const statusEl = document.getElementById("ld-live-status");',
    'const noteEl = document.getElementById("ld-reviewer-note");',
    'for (const btn of document.querySelectorAll("button[data-decision]")) {',
    '  btn.addEventListener("click", async () => {',
    '    const decision = btn.getAttribute("data-decision");',
    '    const note = noteEl ? noteEl.value.trim() : "";',
    '    if (decision === "reject" && !note) {',
    '      if (statusEl) statusEl.textContent = "Provide a non-empty reviewer note before rejecting.";',
    '      return;',
    '    }',
    '    const res = await fetch(cfg.endpoint, {',
    '      method: "POST",',
    '      credentials: "same-origin",',
    '      headers: { "content-type": "application/json" },',
    '      body: JSON.stringify({ token: cfg.token, decision, ...(note ? { note } : {}) }),',
    '    });',
    '    const out = await res.json().catch(() => ({}));',
    '    if (statusEl) {',
    '      statusEl.textContent = res.ok ? ("Recorded decision: " + (out.closeStatus || decision)) : (out.error || "Action refused (" + res.status + ")");',
    '    }',
    '  });',
    '}',
    '</script>',
    '</body>',
    '</html>',
  ].join('\n');
}
