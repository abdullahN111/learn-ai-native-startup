# Ledger Desk — Pre-Commit Personal Data Scanner (`venture/toolkit/privacy-check`)

Scans staged Git files (default) or working-tree / explicit files for secrets and personal-looking values (API keys, webhook secrets, Pakistani CNICs `xxxxx-xxxxxxx-x`, PK IBANs, hyphenated bank accounts, Pakistani `+92`/`03xx` & international phone numbers, and non-synthetic emails) before you commit in GitHub Desktop.

> **Important:** This script is a **second check** beside reading your whole diff in GitHub Desktop — never a replacement for reading the diff yourself.

## Usage

```bash
# Scan currently staged files (default before committing)
node venture/toolkit/privacy-check/privacy-check.mjs

# Scan all modified/untracked files in working tree
node venture/toolkit/privacy-check/privacy-check.mjs --working-tree

# Scan specific files
node venture/toolkit/privacy-check/privacy-check.mjs --files venture/product/docs/personal-data-flows.md

# Optional: also run local OpenAI Privacy Filter over non-fixture files
node venture/toolkit/privacy-check/privacy-check.mjs --working-tree --filter-url http://127.0.0.1:8080
```
