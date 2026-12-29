/**
 * Shared Theme-Aware, Accessible CSS for Ledger Desk ReviewScreen (Step 22).
 *
 * Used identically by:
 * - `ui://ledger-desk/review-open-questions` (MCP App inside Claude & ChatGPT)
 * - `GET /approvals/:approvalId?token=...` (Step 20 signed approval link page)
 *
 * Follows host light/dark theme via `color-scheme: light dark` + standard MCP Apps
 * CSS custom properties, enforces visible keyboard focus (`:focus-visible`), and
 * adapts cleanly to phone-width screens (`@media (max-width: 640px)`).
 */

export const REVIEW_SCREEN_CSS = `
:root {
  color-scheme: light dark;
  --ld-bg: var(--color-background-primary, #ffffff);
  --ld-surface: var(--color-background-secondary, #f8fafc);
  --ld-text: var(--color-text-primary, #0f172a);
  --ld-muted: var(--color-text-secondary, #475569);
  --ld-border: var(--color-border-primary, #cbd5e1);
  --ld-accent: var(--color-accent-primary, #0f766e);
  --ld-accent-contrast: #ffffff;
  --ld-warn-bg: #fef3c7;
  --ld-warn-text: #92400e;
  --ld-danger-bg: #fee2e2;
  --ld-danger-text: #991b1b;
  --ld-badge-bg: #e0f2fe;
  --ld-badge-text: #075985;
  --ld-focus: #2563eb;
}

@media (prefers-color-scheme: dark) {
  :root {
    --ld-bg: var(--color-background-primary, #0f172a);
    --ld-surface: var(--color-background-secondary, #1e293b);
    --ld-text: var(--color-text-primary, #f8fafc);
    --ld-muted: var(--color-text-secondary, #94a3b8);
    --ld-border: var(--color-border-primary, #334155);
    --ld-accent: var(--color-accent-primary, #14b8a6);
    --ld-accent-contrast: #042f2e;
    --ld-warn-bg: #451a03;
    --ld-warn-text: #fde68a;
    --ld-danger-bg: #450a0a;
    --ld-danger-text: #fecaca;
    --ld-badge-bg: #0c4a6e;
    --ld-badge-text: #bae6fd;
    --ld-focus: #60a5fa;
  }
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  padding: 16px;
  font-family: var(--font-sans, system-ui, -apple-system, Segoe UI, Roboto, sans-serif);
  background: var(--ld-bg);
  color: var(--ld-text);
  line-height: 1.45;
}

.ld-root {
  max-width: 780px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ld-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  border-bottom: 1px solid var(--ld-border);
  padding-bottom: 10px;
}

.ld-header h1 {
  margin: 0;
  font-size: 1.15rem;
}

.ld-meta {
  font-size: 0.85rem;
  color: var(--ld-muted);
}

.ld-summary-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  background: var(--ld-surface);
  border: 1px solid var(--ld-border);
  border-radius: 8px;
  padding: 10px 12px;
}

.ld-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ld-stat-label {
  font-size: 0.75rem;
  color: var(--ld-muted);
}

.ld-stat-value {
  font-size: 0.95rem;
  font-weight: 600;
}

.ld-banner {
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 0.875rem;
  border: 1px solid var(--ld-border);
}

.ld-banner-warn {
  background: var(--ld-warn-bg);
  color: var(--ld-warn-text);
}

.ld-banner-danger {
  background: var(--ld-danger-bg);
  color: var(--ld-danger-text);
}

.ld-banner-info {
  background: var(--ld-surface);
  color: var(--ld-text);
}

.ld-card {
  background: var(--ld-surface);
  border: 1px solid var(--ld-border);
  border-radius: 8px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ld-card-top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.ld-supplier {
  font-weight: 600;
}

.ld-amount {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.ld-badge {
  display: inline-block;
  font-size: 0.75rem;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ld-badge-bg);
  color: var(--ld-badge-text);
}

.ld-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.ld-label {
  display: block;
  font-size: 0.82rem;
  font-weight: 600;
  margin-bottom: 4px;
}

.ld-input,
.ld-textarea {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--ld-border);
  border-radius: 6px;
  background: var(--ld-bg);
  color: var(--ld-text);
  font: inherit;
}

.ld-btn {
  padding: 8px 14px;
  border-radius: 6px;
  border: 1px solid var(--ld-border);
  background: var(--ld-bg);
  color: var(--ld-text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.ld-btn-primary {
  background: var(--ld-accent);
  color: var(--ld-accent-contrast);
  border-color: var(--ld-accent);
}

.ld-btn-danger {
  background: var(--ld-danger-bg);
  color: var(--ld-danger-text);
  border-color: var(--ld-danger-text);
}

button:focus-visible,
input:focus-visible,
textarea:focus-visible,
a:focus-visible {
  outline: 3px solid var(--ld-focus);
  outline-offset: 2px;
}

.ld-status-live {
  min-height: 1.25rem;
  font-size: 0.85rem;
  color: var(--ld-muted);
}

.ld-parts-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ld-part-title {
  margin: 0;
  font-size: 1rem;
}

.ld-kpi-value {
  font-size: 1.5rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.ld-table-wrap {
  width: 100%;
  overflow-x: auto;
}

.ld-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}

.ld-table th,
.ld-table td {
  text-align: left;
  padding: 6px 8px;
  border-bottom: 1px solid var(--ld-border);
}

.ld-table th {
  color: var(--ld-muted);
  font-weight: 600;
}

.ld-num {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.ld-bar-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ld-bar-track {
  flex: 1;
  min-width: 56px;
  height: 8px;
  border-radius: 999px;
  background: var(--ld-border);
  overflow: hidden;
}

.ld-bar-fill {
  height: 100%;
  background: var(--ld-accent);
  border-radius: 999px;
}

.ld-action-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ld-action-item {
  border: 1px solid var(--ld-border);
  border-radius: 6px;
  padding: 10px;
  background: var(--ld-bg);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ld-btn-sm {
  padding: 5px 10px;
  font-size: 0.8rem;
}

.ld-confirm-desc {
  margin: 4px 0 8px;
}

@media (max-width: 640px) {
  body {
    padding: 10px;
  }
  .ld-summary-bar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .ld-controls {
    flex-direction: column;
    align-items: stretch;
  }
  .ld-btn {
    width: 100%;
  }
  .ld-table th,
  .ld-table td {
    padding: 5px 6px;
    font-size: 0.8rem;
  }
}
`;
