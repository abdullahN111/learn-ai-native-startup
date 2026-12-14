---
format: 2
name: ledger-desk-ksor
title: Ledger Desk Knowledge Record
description: Approved cash-basis monthly close and retail bookkeeping rules governing Ledger Desk's AI Worker for independent specialty retail shops.
toolchain:
  requires: ">=0.0.61"
  scaffolded: "0.0.61"
database:
  dsn_env: KSOR_DB_URL
---

This record is authoritative for the cash-basis bookkeeping, categorization, reconciliation, and exception-flagging rules that Ledger Desk's AI Worker follows when preparing a Monthly Close Pack for independent 2–10 staff specialty retail shops. It does not cover accrual inventory COGS valuation, certified tax filing, statutory audit opinions, or legal advice.

Write and govern each rule once; every surface derives from it. When a prompt, an agent's memory, or an informal chat note disagrees with an approved rule in this record, this record wins. No rule in `knowledge/rules/` reaches any machine surface or AI Worker until `human:expert` (the Committed Domain Reviewer, ACCA/CA Finalist) approves it.
