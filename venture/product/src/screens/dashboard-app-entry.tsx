/**
 * MCP App Client Entrypoint (`ui://ledger-desk/dashboard`) — Step 38.
 *
 * Uses ONLY the standard MCP Apps SDK (`@modelcontextprotocol/ext-apps/react`):
 * - `useApp` + `useHostStyles` (works identically in Claude and ChatGPT; zero vendor-only APIs)
 * - Every list-item or status-board click triggers a server-checked `app.callServerTool('review_open_questions', ...)`
 *   gated behind an accessible confirmation region (`role="alertdialog"`, `aria-describedby`).
 */

import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useApp, useHostStyles } from '@modelcontextprotocol/ext-apps/react';
import { DashboardScreen } from './DashboardParts.js';
import type { DashboardPayload } from './dashboard-types.js';

function McpDashboardAppHost(): React.ReactElement {
  const [payload, setPayload] = useState<DashboardPayload | null>(null);
  const [hostError, setHostError] = useState<string | null>(null);

  const { app, error } = useApp({
    appInfo: { name: 'ledger-desk-dashboard', version: '1.0.0' },
    capabilities: {},
    onAppCreated: (createdApp) => {
      createdApp.ontoolresult = (result) => {
        const sc = (result as { structuredContent?: unknown })
          ?.structuredContent;
        if (sc && typeof sc === 'object' && 'parts' in sc && 'month' in sc) {
          setPayload(sc as DashboardPayload);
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
        data-component="ledger-desk-dashboard"
        aria-label="Ledger Desk Generative Dashboard"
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
        data-component="ledger-desk-dashboard"
        aria-label="Ledger Desk Generative Dashboard"
      >
        <div className="ld-banner ld-banner-info" role="status" aria-live="polite">
          Waiting for dashboard data from Ledger Desk...
        </div>
      </main>
    );
  }

  return (
    <DashboardScreen
      data={payload}
      onOpenReviewScreen={async ({ month, focusItemId }) => {
        if (!app) throw new Error('MCP host is not connected.');
        const res = await app.callServerTool({
          name: 'review_open_questions',
          arguments: { month },
        });
        if (res.isError) {
          const text =
            (res.content?.[0] as { text?: string } | undefined)?.text ??
            'Review screen call refused by server.';
          throw new Error(text);
        }
        return focusItemId
          ? `Opened Step 22 review screen for ${month} (item ${focusItemId}).`
          : `Opened Step 22 review screen for ${month}.`;
      }}
    />
  );
}

const mountEl = document.getElementById('root');
if (mountEl) {
  createRoot(mountEl).render(<McpDashboardAppHost />);
}
