# Money Desk — Netlify hosting + desktop view design

Date: 2026-12-20

## Intent

Today `Index.html` is served by Apps Script's `doGet()` and talks to `code.gs` through
`google.script.run`. The owner wants a normal-looking site URL on Netlify, with the
spreadsheet logic left in Apps Script, plus a genuinely desktop-friendly screen.
The project is personal, has no other users, and the owner sometimes edits the
Google Sheet by hand.

## Goals

- Host the UI as a static Netlify site with a clean URL; never expose or brand the
  `script.google.com` URL to the user.
- Keep `code.gs` as the only code that reads or writes the spreadsheet.
- Keep the existing mobile view working and add a separate desktop layout.
- Let manually edited sheets show up in the app on demand.

## Non-goals

- No custom domain mapped to the Apps Script web app.
- No user accounts, sign-in, or per-user permissions.
- No changes to spreadsheet columns, formulas, or the existing sheet-reading logic.

## Constraints and decisions

- Apps Script web apps cannot send `Access-Control-Allow-Origin`, so the browser must
  never call `script.google.com` directly. A Netlify Function relays requests
  server-to-server; CORS is therefore irrelevant.
- The web app stays deployed as "Anyone". No token or OAuth is added.
- Hosting is Netlify. One function at `/api/money`; the Apps Script `/exec` URL is
  stored in the `APPS_SCRIPT_URL` environment variable and never appears in page source.
- Two static pages share one API client and one utility module:
  `index.html` (existing mobile layout) and `desktop.html` (new sidebar layout).
- Every call, including saves and "Mark paid", is a POST.
- A Refresh control re-fetches all data so manual sheet edits appear without a reload.
- No runtime npm dependencies. Tests use Node's built-in test runner.
- This workspace is not a git repository, so no commits are made.

## Interface contracts

### Browser to Netlify Function

`POST /api/money`

```json
{ "action": "getData" | "addEntry" | "markPaid", "payload": { } }
```

Success: `200 { "result": ... }`. Failure: `4xx/5xx { "error": "message" }`.

### Netlify Function to Apps Script

`POST <APPS_SCRIPT_URL>`, body `JSON.stringify({ action, payload })`, content type
`text/plain;charset=utf-8` (Apps Script reads `e.postData.contents`).

### Apps Script JSON API

`doPost(e)` parses that body and dispatches only those three actions to the existing
`getData()`, `addEntry(p)`, `markPaid(p)`. `doGet()` returns service info JSON instead
of HTML. All responses use `ContentService.createTextOutput(...)` with JSON MIME type.
Errors return `{ "error": message }` rather than throwing to the caller.

### Shared browser utilities (`shared.js`)

Exports `rs`, `esc`, `monthName`, `prevMonth`, `fmt`, `KINDS`, `COL`, `css`,
`summarize(D, month)`, `drawCharts(D, ctx, ChartCtor, cssFn)`, `duesMarkup(D)`.

`summarize` returns `{ rows, prev, total, ptotal, delta, by, dim, days, top,
hasSalary, net, left, nsTxt }` using the same math as the current dashboard.

### Browser API client (`api.js`)

`api(action, payload)` returns the `result` value or throws an `Error` with the
server's message.

## Left to the implementer

Page markup and CSS for the desktop layout are specified by the plan's task 6; visual
polish beyond that is the implementer's call. Deployment steps (connecting the repo to
Netlify, setting `APPS_SCRIPT_URL`, redeploying the Apps Script web app) are manual and
documented in the final handoff note.
