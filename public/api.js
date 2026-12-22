/* Browser client for the Netlify relay. Replaces google.script.run. */

const KEY = 'moneyDeskPasscode';
let passcode = '';
try { passcode = localStorage.getItem(KEY) || ''; } catch (err) { /* storage blocked */ }

function remember(value) {
  passcode = value;
  try { localStorage.setItem(KEY, value); } catch (err) { /* keep in memory only */ }
}

const send = (action, payload) => fetch('/api/money', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ action, payload, passcode })
});

export async function api(action, payload = {}) {
  let res = await send(action, payload);
  // A 401 means nothing reached the sheet, so retrying is safe.
  if (res.status === 401 && typeof prompt === 'function') {
    const entered = prompt('Enter your Money Desk passcode');
    if (entered) {
      remember(entered.trim());
      res = await send(action, payload);
    }
  }

  let body;
  try {
    body = await res.json();
  } catch (err) {
    throw new Error('Bad response from server');
  }
  if (!res.ok || body.error) throw new Error(body.error || 'Request failed (' + res.status + ')');
  return body.result;
}
