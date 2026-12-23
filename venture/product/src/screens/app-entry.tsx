/**
 * MCP App Client Entrypoint (`ui://ledger-desk/review-open-questions`) — Step 22.
 *
 * Uses ONLY the standard MCP Apps SDK (`@modelcontextprotocol/ext-apps/react`):
 * - `useApp` + `useHostStyles` (works identically in Claude and ChatGPT; zero vendor-only APIs)
 * - Every button click calls a server-checked hidden MCP tool via `app.callServerTool(...)`
 * - Renders the exact same `ReviewScreen` React component used by signed approval links.
 */

import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useApp, useHostStyles } from '@modelcontextprotocol/ext-apps/react';
import { ReviewScreen } from './ReviewScreen.js';
import type { ReviewScreenPayload } from './types.js';

function McpReviewAppHost(): React.ReactElement {
  const [payload, setPayload] = useState<ReviewScreenPayload | null>(null);
  const [hostError, setHostError] = useState<string | null>(null);

  const { app, error } = useApp({
    appInfo: { name: 'ledger-desk-review-screen', version: '1.0.0' },
    capabilities: {},
    onAppCreated: (createdApp) => {
      createdApp.ontoolresult = (result) => {
        const sc = (result as { structuredContent?: unknown })
          ?.structuredContent;
        if (sc && typeof sc === 'object' && 'month' in sc) {
          setPayload(sc as ReviewScreenPayload);
          setHostError(null);
        }
      };
      createdApp.onerror = (err) => {
        setHostError(err instanceof Error ? err.message : String(err));
      };
    },
  });

  useHostStyles(app, app?.getHostContext());

  if (error || hostError) {
    return (
      <main
        className="ld-root"
        role="main"
        data-component="ledger-desk-review-screen"
        aria-label="Ledger Desk Monthly Close Review"
      >
        <div className="ld-banner ld-banner-danger" role="alert">
          {error?.message ?? hostError}
        </div>
      </main>
    );
  }

  if (!payload) {
    return (
      <main
        className="ld-root"
        role="main"
        data-component="ledger-desk-review-screen"
        aria-label="Ledger Desk Monthly Close Review"
      >
        <div className="ld-banner ld-banner-info" role="status" aria-live="polite">
          Waiting for monthly close review data from Ledger Desk...
        </div>
      </main>
    );
  }

  return (
    <ReviewScreen
      data={payload}
      onSaveDraft={async ({ itemId, mode, answer }) => {
        if (!app) throw new Error('MCP host is not connected.');
        const res = await app.callServerTool({
          name: 'save_review_draft',
          arguments: { month: payload.month, itemId, mode, answer },
        });
        if (res.isError) {
          const text =
            (res.content?.[0] as { text?: string } | undefined)?.text ??
            'Draft save refused.';
          throw new Error(text);
        }
      }}
      onSubmitAnswers={async (answers) => {
        if (!app) throw new Error('MCP host is not connected.');
        const res = await app.callServerTool({
          name: 'submit_review_answers',
          arguments: { month: payload.month, answers },
        });
        if (res.isError) {
          const text =
            (res.content?.[0] as { text?: string } | undefined)?.text ??
            'Answer submission refused.';
          throw new Error(text);
        }
      }}
      onSubmitApproval={async ({ decision, note }) => {
        if (!app) throw new Error('MCP host is not connected.');
        const baseArgs = {
          month: payload.month,
          decision,
          ...(note ? { note } : {}),
        };
        const firstRes = await app.callServerTool({
          name: 'submit_close_approval',
          arguments: baseArgs,
        });
        if (firstRes.isError) {
          const text =
            (firstRes.content?.[0] as { text?: string } | undefined)?.text ??
            'Approval decision refused.';
          throw new Error(text);
        }
        const firstSc = (
          firstRes as { structuredContent?: Record<string, unknown> }
        ).structuredContent;
        if (
          firstSc?.status === 'confirmation_required' &&
          typeof firstSc.requestState === 'string'
        ) {
          const question =
            typeof firstSc.question === 'string'
              ? firstSc.question
              : `Confirm ${decision} for ${payload.month}?`;
          const confirmed =
            typeof window !== 'undefined' && typeof window.confirm === 'function'
              ? window.confirm(question)
              : false;
          if (!confirmed) {
            throw new Error('Confirmation cancelled by reviewer.');
          }
          const secondRes = await app.callServerTool({
            name: 'submit_close_approval',
            arguments: {
              ...baseArgs,
              requestState: firstSc.requestState,
              confirm: true,
            },
          });
          if (secondRes.isError) {
            const text =
              (secondRes.content?.[0] as { text?: string } | undefined)?.text ??
              'Confirmed approval decision refused.';
            throw new Error(text);
          }
        }
      }}
    />
  );
}

const mountEl = document.getElementById('root');
if (mountEl) {
  createRoot(mountEl).render(<McpReviewAppHost />);
}
