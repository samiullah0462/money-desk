import { createHash } from 'node:crypto';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { handler } from '../netlify/functions/api.js';

const URL_VALUE = 'https://script.google.com/macros/s/example/exec';
const originalUrl = process.env.APPS_SCRIPT_URL;
let calls;

function event(body, httpMethod = 'POST') {
  return { httpMethod, body: typeof body === 'string' ? body : JSON.stringify({ passHash: createHash('sha256').update('pass').digest('hex'), ...body }) };
}

function stubUpstream(responseText, ok = true, status = 200) {
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok, status, text: async () => responseText };
  };
}

beforeEach(() => {
  process.env.APPS_SCRIPT_URL = URL_VALUE;
  process.env.APP_PASSCODE = 'pass';
  process.env.API_SECRET = 'secret';
  calls = [];
});

afterEach(() => {
  if (originalUrl === undefined) delete process.env.APPS_SCRIPT_URL;
  else process.env.APPS_SCRIPT_URL = originalUrl;
  delete globalThis.fetch;
});

test('relay rejects non-POST requests', async () => {
  const res = await handler(event({ action: 'getData' }, 'GET'));
  assert.equal(res.statusCode, 405);
  assert.equal(calls.length, 0);
});

test('relay rejects a malformed JSON body', async () => {
  const res = await handler(event('{oops'));
  assert.equal(res.statusCode, 400);
  assert.equal(calls.length, 0);
});

test('relay rejects an action outside the allowlist', async () => {
  const res = await handler(event({ action: 'deleteSheet' }));
  assert.equal(res.statusCode, 400);
  assert.equal(calls.length, 0);
});

test('relay reports a missing Apps Script URL', async () => {
  delete process.env.APPS_SCRIPT_URL;
  const res = await handler(event({ action: 'getData' }));
  assert.equal(res.statusCode, 500);
  assert.match(JSON.parse(res.body).error, /APPS_SCRIPT_URL/);
});

test('relay forwards getData and returns the upstream result', async () => {
  stubUpstream(JSON.stringify({ result: { rows: [1] } }));
  const res = await handler(event({ action: 'getData' }));

  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { result: { rows: [1] } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, URL_VALUE);
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers['Content-Type'], 'text/plain;charset=utf-8');
  assert.deepEqual(JSON.parse(calls[0].options.body), { action: 'getData', payload: {}, secret: 'secret' });
});

test('relay forwards a write payload unchanged', async () => {
  stubUpstream(JSON.stringify({ result: { ok: true } }));
  const payload = { kind: 'food', amount: 250, date: '2026-12-20' };
  await handler(event({ action: 'addEntry', payload }));
  assert.deepEqual(JSON.parse(calls[0].options.body), { action: 'addEntry', payload, secret: 'secret' });
});

test('relay surfaces an upstream error message', async () => {
  stubUpstream(JSON.stringify({ error: 'boom' }));
  const res = await handler(event({ action: 'getData' }));
  assert.equal(res.statusCode, 400);
  assert.equal(JSON.parse(res.body).error, 'boom');
});

test('relay reports an upstream HTTP failure', async () => {
  stubUpstream('oops', false, 503);
  const res = await handler(event({ action: 'getData' }));
  assert.equal(res.statusCode, 502);
});

test('relay reports an unreadable upstream response', async () => {
  stubUpstream('not json');
  const res = await handler(event({ action: 'getData' }));
  assert.equal(res.statusCode, 502);
});

test('relay rejects a wrong passcode without calling the sheet', async () => {
  const res = await handler(event({ action: 'getData', passHash: 'nope' }));
  assert.equal(res.statusCode, 401);
  assert.equal(calls.length, 0);
});
