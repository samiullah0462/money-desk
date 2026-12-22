# Money Desk

The UI is a static site on Netlify. The spreadsheet logic stays in Google Apps Script.

## Deploy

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
