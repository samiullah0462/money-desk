/* Browser client for the Netlify relay. Replaces google.script.run. */

export async function api(action, payload = {}) {
  const res = await fetch('/api/money', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, payload })
  });

  let body;
  try {
    body = await res.json();
  } catch (err) {
    throw new Error('Bad response from server');
  }
  if (!res.ok || body.error) throw new Error(body.error || 'Request failed (' + res.status + ')');
  return body.result;
}
