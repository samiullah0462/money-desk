import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadCode() {
  const source = fs.readFileSync(new URL('../code.gs', import.meta.url), 'utf8');
  const outputs = [];
  const ctx = {
    console,
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'secret' }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: text => ({
        setMimeType(type) { outputs.push({ text, type }); return this; }
      })
    },
    Utilities: { formatDate: () => '2026-12-20' },
    SpreadsheetApp: { openById: () => ({ getSpreadsheetTimeZone: () => 'UTC', getSheetByName: () => null }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    HtmlService: { createHtmlOutputFromFile: () => ({}), XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' } }
  };
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  return { ctx, outputs };
}

function post(ctx, action, payload = {}) {
  return ctx.doPost({ postData: { contents: JSON.stringify({ action, payload, secret: 'secret' }) } });
}

function last(outputs) {
  return JSON.parse(outputs[outputs.length - 1].text);
}

test('doPost returns getData result as JSON', () => {
  const { ctx, outputs } = loadCode();
  const fixture = { rows: [{ a: 1 }] };
  let called = false;
  ctx.getData = () => { called = true; return fixture; };

  post(ctx, 'getData');
  assert.equal(called, true);
  assert.deepEqual(last(outputs), { result: fixture });
  assert.equal(outputs[0].type, 'application/json');
});

test('doPost forwards the payload to addEntry', () => {
  const { ctx, outputs } = loadCode();
  const payload = { kind: 'food', amount: 200 };
  let got;
  ctx.addEntry = p => { got = p; return { ok: true, row: 9 }; };

  post(ctx, 'addEntry', payload);
  assert.equal(got.kind, 'food');
  assert.equal(got.amount, 200);
  assert.deepEqual(last(outputs), { result: { ok: true, row: 9 } });
});

test('doPost forwards the payload to markPaid', () => {
  const { ctx, outputs } = loadCode();
  const payload = { kind: 'fee', row: 4 };
  let got;
  ctx.markPaid = p => { got = p; return { ok: true, amount: 500 }; };

  post(ctx, 'markPaid', payload);
  assert.equal(got.kind, 'fee');
  assert.equal(got.row, 4);
  assert.deepEqual(last(outputs), { result: { ok: true, amount: 500 } });
});

test('doPost rejects an unknown action without calling sheet functions', () => {
  const { ctx, outputs } = loadCode();
  let called = false;
  ctx.getData = () => { called = true; };

  post(ctx, 'dropSheet');
  assert.equal(called, false);
  assert.deepEqual(last(outputs), { error: 'Unknown action.' });
});

test('doPost turns a thrown sheet error into a JSON error', () => {
  const { ctx, outputs } = loadCode();
  ctx.getData = () => { throw new Error('boom'); };

  post(ctx, 'getData');
  assert.deepEqual(last(outputs), { error: 'boom' });
});

test('doGet returns service info instead of HTML', () => {
  const { ctx, outputs } = loadCode();

  ctx.doGet({});
  const body = last(outputs);
  assert.equal(body.service, 'Money Desk API');
  assert.deepEqual(body.actions, ['getData', 'addEntry', 'markPaid']);
  assert.equal(outputs[0].type, 'application/json');
});

test('parseDate_ reads the sheet text date format', () => {
  const { ctx } = loadCode();
  const d = ctx.parseDate_('17 Nov, 26 / Tue');
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 10);
  assert.equal(d.getDate(), 17);
});

test('feeAmt_ uses the late amount after the due date', () => {
  const { ctx } = loadCode();
  const v = ['', '', '', '', '', '17 Nov, 26 / Tue', 100, 150, 0];
  assert.equal(ctx.feeAmt_(v, new Date(2026, 11, 20)), 150);
  assert.equal(ctx.feeAmt_(v, new Date(2026, 9, 20)), 100);
});

test('doPost rejects a request without the shared secret', () => {
  const { ctx, outputs } = loadCode();
  ctx.doPost({ postData: { contents: JSON.stringify({ action: 'getData' }) } });
  assert.deepEqual(last(outputs), { error: 'Unauthorized.' });
});

test('fmtDate_ ignores only the typed column error', () => {
  const { ctx } = loadCode();
  ctx.SpreadsheetApp.flush = () => {};
  const failing = message => ({ setNumberFormat() { throw new Error(message); } });
  ctx.fmtDate_(failing("You can't set the number format of cells in a typed column."));
  assert.throws(() => ctx.fmtDate_(failing('Other failure')), /Other failure/);
});

test('loan status, not Date Paid, decides whether a loan is open', () => {
  const { ctx } = loadCode();
  assert.equal(ctx.unpaid_(' Unpaid'), true);
  assert.equal(ctx.unpaid_(' Paid'), false);
});

test('calc_ evaluates sums and rejects other input', () => {
  const { ctx } = loadCode();
  assert.equal(ctx.calc_('130*2+250'), 510);
  assert.ok(Number.isNaN(ctx.calc_('alert(1)')));
});

test('joinSum_ extends a number or a formula', () => {
  const { ctx } = loadCode();
  assert.equal(ctx.joinSum_('', 230, '280'), '=230+280');
  assert.equal(ctx.joinSum_('=130*2+250', 510, '40'), '=130*2+250+40');
});
