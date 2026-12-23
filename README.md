# Money Desk

A personal finance app that uses Google Sheets as its database. The UI is a static site on
Netlify, and the spreadsheet logic runs in Google Apps Script.

```
Browser  ->  Netlify function (/api/money)  ->  Apps Script (code.gs)  ->  Google Sheet
```

## Features

- Dashboard with monthly totals, charts and latest transactions, on mobile and desktop.
- Add expenses (Food, Office, Personal, Home), loans, BC savings and salary.
- Amounts can be sums such as `130*2+250`; the sheet keeps them as formulas.
- Food, Personal and Home entries can join the same day's line (`Daal Mash + Biryani`,
  `=230+510`). The line keeps its first category. Office always gets a new row.
- Mark digital loans, personal loans and university instalments as paid. A digital loan is
  open while its **Status** is `Unpaid`.
- Passcode protected. The browser saves only a SHA-256 hash of the passcode; treat it like
  the passcode itself, since it is enough to sign in.

## Sheet tabs

`Food Expenses`, `Office Expenses`, `Personal Expenses`, `Home Expenses`, `Digital Loans`,
`Loan From Persons`, `BC Savings` and `Salary`. The university fee tab is also read; see
`code.gs` for its name and the column layouts. Set `SS_ID` in `code.gs` to your spreadsheet.

## Deploy

Set the passcode and secret from [Security](#security) first.

1. In Apps Script, replace `code.gs` with the version in this folder and deploy it as a
   **web app** executing as you, with access **Anyone**. Copy the `/exec` URL.
2. Connect this folder to Netlify. No build command is needed; `netlify.toml` publishes
   only `public/` (the browser files) and enables functions from `netlify/functions`.
   `code.gs` and the function source stay outside the published site.
3. Add the environment variable `APPS_SCRIPT_URL` in Netlify (Site settings →
   Environment variables) and paste the `/exec` URL from step 1.
4. Redeploy. Open the Netlify URL. `/index.html` is the mobile view; wide screens open
   `/desktop.html`. The "Mobile view" link on the desktop page switches back, and stays
   in effect for that tab until you open a new one.

`POST /api/money` accepts `{ "action": "getData" | "addEntry" | "markPaid", "payload": {...} }`.
The browser never calls `script.google.com` directly, so CORS does not apply.

Use **Refresh** in either view after editing the Google Sheet by hand.

## Security

Set these before using the app; requests are refused without them.

- Netlify environment variables: `APP_PASSCODE` (what you type in the app; make it long) and `API_SECRET` (a different long random string).
- Apps Script, Project Settings, Script properties: `API_SECRET`, same value as in Netlify.

After changing `code.gs`, update the existing deployment with a new version, then redeploy Netlify.

Changed environment variables only reach the site with a new production deploy. Start one
from the latest commit on `main`, for example by pushing a commit. If a deploy fails with
`git ref refs/heads/<commit id> does not exist`, Netlify was asked to build a commit id as
if it were a branch: retrying that deploy repeats the error, so start a new one from `main`.

Avoid short or common passcodes such as `1234`. Besides being easy to guess, they can match
sample values in the tests or docs, and Netlify's secret scanning then fails the build.

## Tests

```
npm test
```
