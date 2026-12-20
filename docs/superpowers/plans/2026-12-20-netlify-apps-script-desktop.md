# Money Desk Netlify + Desktop View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move Money Desk's HTML UI to Netlify while keeping all sheet logic in Apps Script, and add a separate desktop-first layout.

**Architecture:** Apps Script gains `doGet`/`doPost` JSON endpoints wrapping the existing `getData`, `addEntry` and `markPaid`. One Netlify Function relays browser calls to the Apps Script web app URL from an environment variable, so no browser ever calls `script.google.com` and CORS never applies. Two static pages, `index.html` (mobile) and `desktop.html` (desktop), share `api.js` and `shared.js`.

**Tech Stack:** Google Apps Script (V8), Netlify Functions (Node 20, ESM), plain HTML with ES modules, Chart.js 4 via CDN, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-20-netlify-apps-script-desktop-design.md`

## Global Constraints

- Apps Script deployment is "Anyone"; do not add auth, tokens, or sign-in.
- Never reference the Apps Script `/exec` URL in page source; read `APPS_SCRIPT_URL` only in the function.
- All three actions are POSTs. Allowlist actions in both the function and `doPost`.
- Do not change spreadsheet columns, formulas, or the bodies of `getData`, `addEntry`, `markPaid`, `parseDate_`, `feeAmt_`, `nextRow_`, `put_`, `today_`, `sheetName_`.
- No npm dependencies; tests run with `node --test`.
- Workspace is not a git repository; omit commit steps.

## Review Focus

- Manual sheet edits between visits: Refresh must re-fetch all data — pinned by the page-wiring test in task 5.
- An unknown or malformed action must never reach Apps Script — pinned by the allowlist test in task 3.
- An Apps Script error message must reach the user instead of a silent failure — pinned by the error tests in tasks 2, 3 and 4.
- Text-format sheet dates such as `17 Nov, 26 / Tue` and overdue fee amounts must keep working — pinned by the regression test in task 2.
- A failed save must not leave the Save button stuck disabled — pinned by the page-wiring test in task 5.

---

### Task 1: Shared browser utilities

**Files:**
- Create: `package.json`
- Create: `shared.js`
- Create: `tests/shared.test.js`

**Interfaces:**
- Produces: ES module exports `rs(n)`, `esc(s)`, `monthName(m)`, `prevMonth(m)`, `fmt(d)`, `KINDS`, `COL`, `css(v)`, `summarize(D, month)`, `drawCharts(D, ctx, ChartCtor, cssFn)`, `duesMarkup(D)`.
- Consumed by tasks 5 and 6.

- [ ] **Step 1: Write failing tests in `tests/shared.test.js`**

Assert: `rs(1234) === 'Rs 1,234'`; `esc('<a & "b">') === '&lt;a &amp; &quot;b&quot;&gt;'`; `monthName('2026-12') === 'December 2026'`; `prevMonth('2026-01') === '2025-12'`; `fmt('2026-12-20') === '20 Dec'`; with a fixture `D` containing Dec and Nov rows, `salary` for Dec, `today: '2026-12-20'`, `nextSalary: '2027-01-05'`, `labels` for all four types, assert `summarize(D,'2026-12').total`, `.delta`, `.by.food`, `.dim === 31`, `.days === 20`, `.net`, `.left`, `.nsTxt === '16 days · 5 Jan'`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/shared.test.js`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `package.json` and `shared.js`**

`package.json`: `{ "type": "module", "scripts": { "test": "node --test" } }`. Move the existing `rs`, `esc`, `monthName`, `prevMonth`, `fmt`, `KINDS`, `COL`, `css`, chart drawing and dues markup out of `Index.html` into `shared.js` unchanged in behavior. `drawCharts` takes `ChartCtor` and `cssFn` as arguments instead of reading globals. `summarize(D, month)` returns exactly the object named in Interfaces, using the current dashboard math. `duesMarkup(D)` returns the current dues HTML and keeps the two-step "Tap to confirm" behavior in the pages, not in this module.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/shared.test.js`
Expected: PASS.

### Task 2: Apps Script JSON API

**Files:**
- Modify: `code.gs`
- Test: `tests/apps-script.test.js`

**Interfaces:**
- Consumes: existing `getData()`, `addEntry(p)`, `markPaid(p)`.
- Produces: `doGet(e)` and `doPost(e)` returning `ContentService` text output with JSON MIME type; `doPost` dispatches `getData`, `addEntry`, `markPaid` and returns `{ result: ... }` or `{ error: message }`.

- [ ] **Step 1: Write failing tests in `tests/apps-script.test.js`**

Load `code.gs` with `node:vm` into a context stubbed with `ContentService.createTextOutput(text).setMimeType(type)`, `Utilities.formatDate`, `SpreadsheetApp`, `LockService`, `HtmlService`. Override the context's `getData`, `addEntry`, `markPaid` with spies. Assert: `doPost({postData:{contents:JSON.stringify({action:'getData'})}})` output parses to `{result: fixture}` and `getData` was called; each of `addEntry` and `markPaid` is called with the supplied `payload`; an unknown action returns `{error: 'Unknown action.'}`; a spy that throws yields `{error: 'boom'}`; `doGet({})` returns JSON service info; `parseDate_('17 Nov, 26 / Tue')` yields 2026-11-17; `feeAmt_` returns the overdue amount when the due date is past.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/apps-script.test.js`
Expected: FAIL — `doPost` is not a function.

- [ ] **Step 3: Implement the JSON endpoints in `code.gs`**

Replace the HTML-serving `doGet()` with a JSON info response. Add `json_(o)` returning `ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)`. Add `doPost(e)` that parses `e.postData.contents`, allowlists the three actions, dispatches to the existing functions with `req.payload || {}`, and catches errors into `{error: message}`. Leave every other function body untouched.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/apps-script.test.js`
Expected: PASS.

### Task 3: Netlify relay function

**Files:**
- Create: `netlify/functions/api.js`
- Create: `netlify.toml`
- Test: `tests/proxy.test.js`

**Interfaces:**
- Consumes: the Apps Script contract from task 2.
- Produces: `export const handler = async (event) => ({ statusCode, headers, body })`, reachable at `POST /api/money`.

- [ ] **Step 1: Write failing tests in `tests/proxy.test.js`**

Stub `globalThis.fetch`, set `process.env.APPS_SCRIPT_URL`. Assert: non-POST returns 405; malformed JSON body returns 400; unknown action returns 400 and `fetch` is not called; missing `APPS_SCRIPT_URL` returns 500; a valid `getData` call forwards `JSON.stringify({action:'getData',payload:{}})` with `text/plain;charset=utf-8` to the env URL and returns `{statusCode:200, body: {result: ...}}`; upstream `{error:'boom'}` returns 400 with that message; upstream non-OK or invalid JSON returns 502.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/proxy.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `netlify/functions/api.js` and `netlify.toml`**

`api.js`: ESM `export const handler`, allowlist `getData`/`addEntry`/`markPaid`, POST only, JSON response helper, env-var URL, `fetch` with a 20-second abort timeout, upstream errors mapped as tested. `netlify.toml`: publish `"."`, functions directory `"netlify/functions"`. Add a short `README.md` note listing `APPS_SCRIPT_URL` as the only required environment variable and the Apps Script redeploy step.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/proxy.test.js`
Expected: PASS.

### Task 4: Browser API client

**Files:**
- Create: `api.js`
- Test: `tests/api-client.test.js`

**Interfaces:**
- Consumes: task 3's `/api/money` contract.
- Produces: `export async function api(action, payload = {})`, resolving to `result` and throwing `Error` with the server message.

- [ ] **Step 1: Write failing tests in `tests/api-client.test.js`**

Stub `globalThis.fetch`. Assert: `api('getData')` calls `/api/money` with method POST and body `{"action":"getData","payload":{}}`; resolves to the `result` value; a 400 response with `{error:'Nope'}` rejects with `Error('Nope')`; a non-JSON body rejects with a readable message; a thrown `fetch` rejects without hanging.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/api-client.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `api.js`**

Post JSON to `/api/money`, parse the response defensively, throw `Error(body.error || 'Request failed (status)')` on failure, return `body.result` on success. No DOM dependencies.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/api-client.test.js`
Expected: PASS.

### Task 5: Rewire the mobile view

**Files:**
- Modify: `index.html`
- Modify: `tests/pages.test.js`

**Interfaces:**
- Consumes: `api(action, payload)` from task 4; all exports from `shared.js` in task 1.
- Produces: mobile page at `/index.html` with a `#refresh` control and no `google.script.run`.

- [ ] **Step 1: Write failing page-wiring tests in `tests/pages.test.js`**

Read `index.html` and assert: it does not contain `google.script.run`; it imports `./api.js` and `./shared.js`; it contains IDs `#month`, `#refresh`, `#body`, `#f`, `#save`, `#duebody` and a `nav` with three `data-v` buttons; the string `load()` appears in the `#refresh` click handler. Assert `window.innerWidth >= 1100` redirect to `./desktop.html` is present gated by `sessionStorage` so a forced mobile choice survives.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/pages.test.js`
Expected: FAIL — file contains `google.script.run`, no imports, no `#refresh`.

- [ ] **Step 3: Update `index.html`**

Convert the inline script to a module importing `api.js` and `shared.js`. Replace the three `google.script.run` blocks with `api('getData')`, `api('addEntry', p)` and `api('markPaid', {...})` calls, keeping the same success behavior (optimistic row push, cat list update, dues removal, toast). Keep the Save button's disabled state cleared in both success and failure paths. Add a small `#refresh` button in the header whose click calls `load()` and shows a toast. Add the width redirect guarded by `sessionStorage.getItem('mdForceMobile')`. Keep all existing mobile CSS and markup otherwise unchanged.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/pages.test.js`
Expected: PASS.

### Task 6: Desktop view

**Files:**
- Create: `desktop.html`
- Modify: `tests/pages.test.js`

**Interfaces:**
- Consumes: `api(action, payload)` from task 4; all exports from `shared.js` in task 1.

- [ ] **Step 1: Extend the page-wiring tests for the desktop page**

Read `desktop.html` and assert: no `google.script.run`; imports `./api.js` and `./shared.js`; contains a sidebar nav with `data-v="dash"`, `data-v="add"`, `data-v="dues"`; contains `#month`, `#refresh`, `#dashbody`, `#duebody`, `#c1`, `#c2`, `#c3`, `#c4` and a `<table>` for latest transactions; contains a link that sets `sessionStorage.mdForceMobile` before navigating to `./index.html`; contains a media query at `max-width: 900px` that turns the sidebar into a top bar.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/pages.test.js`
Expected: FAIL — `desktop.html` not found.

- [ ] **Step 3: Create `desktop.html`**

Build a self-contained desktop page using `shared.js` utilities and charts: fixed left sidebar (brand, three nav items, Refresh, mobile-view link), sticky top bar (month select), dashboard with hero, four KPI cards, two half-width charts plus two full-width charts, and a wide transaction table with date, type, description, category and amount columns. Add view uses a two-column form card with the same fields and validation as mobile. Dues use full-width tables with the same two-step "Tap to confirm" mark-paid behavior. All three actions call `api(...)`. Below 900px, the sidebar becomes a horizontal top bar so the page stays usable.

- [ ] **Step 4: Run all tests to verify they pass**

Run: `node --test`
Expected: PASS for all test files.

## Self-review

Every spec requirement maps to a task: static Netlify hosting (3), Apps Script kept as sole sheet writer (2), no CORS (3), clean URL / hidden script URL (3), mobile view kept (5), desktop view (6), refresh for manual edits (5 and 6), POST-only writes (2, 3, 4), personal/no-auth (global constraints). Types and names are consistent across tasks: `api`, `summarize`, `drawCharts`, `duesMarkup`, `doGet`, `doPost`, `handler`. No commit steps are present because the workspace is not a git repository.
