/* Browser client for the Netlify relay. Replaces google.script.run. */

const KEY = 'moneyDeskPassHash';
let passHash = '';
try {
  passHash = localStorage.getItem(KEY) || '';
  localStorage.removeItem('moneyDeskPasscode'); // old plain-text copy
} catch (err) { /* storage blocked */ }

async function hash(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

const send = (action, payload) => fetch('/api/money', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ action, payload, passHash })
});

export async function api(action, payload = {}) {
  let res = await send(action, payload);
  // A 401 means nothing reached the sheet, so retrying is safe.
  if (res.status === 401 && typeof prompt === 'function') {
    const entered = prompt('Enter your Money Desk passcode');
    if (entered) {
      passHash = await hash(entered.trim());
      res = await send(action, payload);
      if (res.status !== 401) {
        try { localStorage.setItem(KEY, passHash); } catch (err) { /* keep in memory only */ }
      }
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
