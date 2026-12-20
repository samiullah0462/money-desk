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
- Task 5: Ruling: renamed `Index.html` to `index.html` — Netlify's publish root is case-sensitive on Linux and expects lowercase — cost: Apps Script no longer has an HTML page to serve, which is intended.
- Task 5: Ruling: moved the mobile inline script into `mobile.js` and loaded it as a module — avoids a 500-line inline edit and makes the page's data calls testable — cost: one extra static file.
- Task 5: Ruling: an external formatter rewrote `Index.html` into 2-space HTML before this task; behavior was verified intact and preserved — cost: a large formatting-only diff.
- Task 5: complete (commit c2bfc3f, tests: `node --test` → exit 0 — 33/33 pass)
- Task 6: Ruling: plan expects `#c1`–`#c4` and the transaction `<table>` to be static in `desktop.html`, but they are rendered by `desktop.js` like the original mobile view so Chart.js sees visible canvases and month/view switches recreate charts cleanly — moved those assertions to the rendering script — cost: none functionally, one test assertion relocated.
- Task 6: Ruling: `tests/shared.test.js` was changed in Task 5 to cover `killCharts` but was missed by that task's `git add`; bundled into this task's commit — cost: none, all changes now tracked.
- Task 6: complete (commit dc2d3a1, tests: `node --test` → exit 0 — 37/37 pass)

## Whole-branch review

- Critical: `/api/money` was not routed to the Netlify Function (default path is `/.netlify/functions/api`), so every browser call would 404 in production — added a `[[redirects]]` rewrite in `netlify.toml` and a config test — cost: none, required for the app to work at all.
- Important: desktop Refresh errors were written only into the hidden dashboard view when Add or Dues was active — added a visible toast in the catch — cost: none.
- Important: no test pinned the deployed route or module loading — added `netlify.toml` route assertions and `type="module"` assertions — cost: three extra tests.
- Important: `publish = "."` exposed `code.gs` and the function source as static files — moved browser assets to `public/` and set `publish = "public"` — cost: six file moves and updated test paths; deviates from the plan's Task 3 text, but keeps server-side source private.
- Minor (deferred): desktop dues rendering duplicates `shared.js:duesMarkup` — a future refactor can extract a shared data helper; no behavior difference today.
- Minor: stale `code.gs` header still named `Index.html` — corrected.
- Review fixes complete (tests: `node --test` → exit 0 — 40/40 pass)
