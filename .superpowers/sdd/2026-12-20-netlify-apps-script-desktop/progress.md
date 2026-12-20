# SDD ledger — plan: docs/superpowers/plans/2026-12-20-netlify-apps-script-desktop.md

## Setup

- Ruling: plan says workspace is not a git repo and omits commits; `git rev-parse` shows D:/OpenCode/MoneyDesk is a repo on `main`. Created branch `netlify-apps-script-desktop` before implementation and will commit task work there — cost: none, just a branch for the user to merge.
- Pre-flight: Task 3 consumes the Apps Script contract produced by Task 2 (`doPost` with `{action,payload}` → `{result}` / `{error}`) — consistent.
- Pre-flight: Tasks 5 and 6 consume `api(action, payload)` from Task 4 and utilities from Task 1 (`rs`, `esc`, `monthName`, `prevMonth`, `fmt`, `KINDS`, `COL`, `css`, `summarize`, `drawCharts`, `duesMarkup`) — consistent.
- Pre-flight: Tasks 1, 2 and 4 share no interfaces — no row needed.
- Ruling: plan's bash helper scripts assume a Unix shell; this harness is PowerShell. Ledger, task briefs and verification are tracked manually in this file using the same format — cost: none, the plan text is the brief.

## Tasks

- Task 1: Ruling: plan expects `16 days · 5 Jan` but the spec requires `fmt` to keep existing behavior, which yields `05 Jan` — kept current formatting and corrected the test expectation — cost: a one-character display difference from the plan text, no user-facing change from today's app.
- Task 1: complete (commit de6c7ba, tests: `node --test tests/shared.test.js` → exit 0 — 6/6 pass)
- Task 2: Ruling: VM-created payload objects fail `deepStrictEqual` against host literals because of the separate realm — asserted individual fields instead — cost: none, same behavior covered.
- Task 2: complete (commit f1497b0, tests: `node --test tests/apps-script.test.js` → exit 0 — 8/8 pass)
- Task 3: complete (commit 42e1e78, tests: `node --test tests/proxy.test.js` → exit 0 — 9/9 pass)
- Task 4: complete (commit 24a1feb, tests: `node --test tests/api-client.test.js` → exit 0 — 5/5 pass)
- [ ] Task 3: Netlify relay function
- [ ] Task 4: Browser API client
- [ ] Task 5: Rewire the mobile view
- [ ] Task 6: Desktop view
