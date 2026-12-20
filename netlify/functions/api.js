/* Money Desk relay: browser -> Netlify Function -> Apps Script web app. */

const ACTIONS = new Set(['getData', 'addEntry', 'markPaid']);

const reply = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
});

export const handler = async event => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST.' });

  let req;
  try {
    req = JSON.parse(event.body || '{}');
  } catch (err) {
    return reply(400, { error: 'Invalid request.' });
  }

  const action = req && req.action;
  if (!ACTIONS.has(action)) return reply(400, { error: 'Unknown action.' });

  const url = process.env.APPS_SCRIPT_URL;
  if (!url) return reply(500, { error: 'APPS_SCRIPT_URL is not configured.' });

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, payload: req.payload || {} }),
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) return reply(502, { error: 'The sheet service is unavailable.' });

    let data;
    try {
      data = JSON.parse(await res.text());
    } catch (err) {
      return reply(502, { error: 'The sheet service returned an unreadable response.' });
    }
    if (data.error) return reply(400, { error: data.error });
    return reply(200, { result: data.result });
  } catch (err) {
    return reply(502, { error: 'Could not reach the sheet service.' });
  }
};
