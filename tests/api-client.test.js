import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../public/api.js';

afterEach(() => { delete globalThis.fetch; });

test('api posts the action and payload to /api/money', async () => {
  let call;
  globalThis.fetch = async (url, options) => {
    call = { url, options };
    return { ok: true, status: 200, json: async () => ({ result: { ok: true } }) };
  };

  const result = await api('addEntry', { kind: 'food', amount: 100 });
  assert.equal(call.url, '/api/money');
  assert.equal(call.options.method, 'POST');
  assert.equal(call.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(call.options.body), { action: 'addEntry', payload: { kind: 'food', amount: 100 }, passHash: '' });
  assert.deepEqual(result, { ok: true });
});

test('api sends an empty payload when none is given', async () => {
  let call;
  globalThis.fetch = async (url, options) => {
    call = { url, options };
    return { ok: true, status: 200, json: async () => ({ result: [] }) };
  };

  await api('getData');
  assert.deepEqual(JSON.parse(call.options.body), { action: 'getData', payload: {}, passHash: '' });
});

test('api rejects with the server error message', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: 'Nope' }) });

  await assert.rejects(api('getData'), error => error instanceof Error && error.message === 'Nope');
});

test('api rejects an unreadable response with a readable message', async () => {
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => { throw new SyntaxError('bad json'); }
  });

  await assert.rejects(api('getData'), /Bad response/);
});

test('api propagates a network failure', async () => {
  globalThis.fetch = async () => { throw new Error('offline'); };

  await assert.rejects(api('getData'), /offline/);
});
