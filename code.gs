/**
 * Money Desk sheet API for the "Financial_Management_System" sheet.
 * Apps Script serves JSON only; the UI is hosted separately on Netlify.
 */
const SS_ID = '151tFN8TINhNTsbjVEWhc5M_qSLsUFok1pnXjR3O02GI';
const DF = 'dd MMM, yy / ddd';
// Expense tabs: A:E = Sr., Date, Item, Category, Amount
const TYPES = {
  food:     { label: 'Food',     sheet: 'Food Expenses' },
  office:   { label: 'Office',   sheet: 'Office Expenses' },
  personal: { label: 'Personal', sheet: 'Personal Expenses' },
  home:     { label: 'Home',     sheet: 'Home Expenses' }
};
const SHEETS = { dloan: 'Digital Loans', ploan: 'Loan From Persons', bc: 'BC Savings', salary: 'Salary' };
const AMTCOL = { dloan: 4, salary: 4 };   // column holding the amount (default 5 = E)
const MONTHS = { jan:0, feb:1, mar:2, apr:3, may:4, jun:5, jul:6, aug:7, sep:8, oct:9, nov:10, dec:11 };

/** JSON responses for the externally hosted UI. */
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return json_({ service: 'Money Desk API', actions: ['getData', 'addEntry', 'markPaid'] });
}

/** Single entry point for browser calls relayed by the Netlify function. */
function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const secret = PropertiesService.getScriptProperties().getProperty('API_SECRET');
    if (!secret || req.secret !== secret) return json_({ error: 'Unauthorized.' });
    const action = String(req.action || '');
    const p = req.payload || {};
    if (action === 'getData') return json_({ result: getData() });
    if (action === 'addEntry') return json_({ result: addEntry(p) });
    if (action === 'markPaid') return json_({ result: markPaid(p) });
    return json_({ error: 'Unknown action.' });
  } catch (err) {
    return json_({ error: err && err.message ? err.message : String(err) });
  }
}

/** Sheet dates may be real dates or text like "17 Nov, 26 / Tue". */
function parseDate_(v) {
  if (v instanceof Date) return v;
  const m = String(v).match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*,?\s+(\d{2,4})/);
  if (!m || MONTHS[m[2].toLowerCase()] === undefined) return null;
  let y = +m[3]; if (y < 100) y += 2000;
  return new Date(y, MONTHS[m[2].toLowerCase()], +m[1]);
}
function sheetName_(k) { return TYPES[k] ? TYPES[k].sheet : SHEETS[k]; }

/** First empty row after the last numeric amount below the "Sr." header row. */
function nextRow_(sh, col) {
  const v = sh.getRange(1, 1, sh.getMaxRows(), col).getValues();
  let h = 0;
  for (let i = 0; i < v.length; i++) if (v[i][0] === 'Sr.') { h = i; break; }
  for (let i = v.length - 1; i > h; i--) if (typeof v[i][col - 1] === 'number') return i + 2;
  return h + 2;
}
/** Sets a cell only if it does not hold a formula (keeps your sheet formulas safe). */
function put_(sh, r, c, v) { const x = sh.getRange(r, c); if (!x.getFormula()) x.setValue(v); }
function feeAmt_(v, today) {
  const due = parseDate_(v[5]);
  return (due && today > due) ? (Number(v[7]) || v[6]) : v[6];
}
/** Table (typed) columns reject number formats and already format their own dates. */
function fmtDate_(range) {
  SpreadsheetApp.flush(); // surface earlier write errors outside the try
  try {
    range.setNumberFormat(DF);
    SpreadsheetApp.flush();
  } catch (err) {
    if (!/typed column/i.test(err.message)) throw err;
  }
}
/** A loan is open while Status says Unpaid; "Date Paid" may already hold the due date. */
function unpaid_(status) { return String(status).trim().toLowerCase() === 'unpaid'; }
/** Plain arithmetic only; anything else gives NaN. */
function calc_(e) {
  if (!/^[\d.+\-*\/()]+$/.test(e) || /\*\*|\/\//.test(e)) return NaN;
  try { return Function('"use strict";return (' + e + ')')(); } catch (err) { return NaN; }
}
function today_() { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }

/** Everything the app needs, in one call. */
function getData() {
  const ss = SpreadsheetApp.openById(SS_ID), tz = ss.getSpreadsheetTimeZone();
  const iso = function (d) { return d ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : ''; };
  const get = function (n) { const s = ss.getSheetByName(n); return s ? s.getDataRange().getValues() : []; };
  const today = today_(), rows = [], cats = {};

  Object.keys(TYPES).forEach(function (k) {
    const seen = {};
    get(TYPES[k].sheet).slice(1).forEach(function (r) {
      const d = parseDate_(r[1]);
      if (typeof r[4] !== 'number' || !r[4] || !d) return;
      const c = String(r[3] || '').trim(); if (c) seen[c] = 1;
      rows.push({ t: k, d: iso(d), n: String(r[2] || ''), c: c, a: r[4] });
    });
    cats[k] = Object.keys(seen).sort();
  });

  const dues = { dloans: [], ploans: [], fees: [] };
  get('Digital Loans').forEach(function (r, i) {   // unpaid = has amount, Status "Unpaid"
    if (i && typeof r[3] === 'number' && unpaid_(r[10]))   // Balance is a running total, so use Credit - Debit
      dues.dloans.push({ row: i + 1, d: iso(parseDate_(r[1])), who: String(r[2]), a: (Number(r[6]) || r[3]) - (Number(r[8]) || 0) });
  });
  get('Loan From Persons').forEach(function (r, i) {
    if (i && typeof r[4] === 'number' && !String(r[2]).trim())
      dues.ploans.push({ row: i + 1, d: iso(parseDate_(r[1])), who: String(r[3]), a: r[4] - (Number(r[5]) || 0) });
  });
  get('University Fee').forEach(function (r, i) {  // upcoming = balance left, nothing paid yet
    const due = parseDate_(r[5]);
    if (i && due && typeof r[9] === 'number' && r[9] > 0 && !(Number(r[8]) > 0))
      dues.fees.push({ row: i + 1, d: iso(due), who: 'Sem ' + r[2] + ' · instalment ' + r[4] + ' of ' + r[3], a: feeAmt_(r, today) });
  });

  const sal = get('Salary'), h = sal.findIndex(function (r) { return r[0] === 'Sr.'; }), salary = [];
  sal.forEach(function (r, i) {
    const d = parseDate_(r[1]);
    if (h >= 0 && i > h && typeof r[3] === 'number' && r[3] > 0 && d)
      salary.push({ d: iso(d), base: r[3], net: (typeof r[7] === 'number' && r[7] > 0) ? r[7] : r[3] });
  });
  const ns = sal[1] ? parseDate_(sal[1][2]) : null;

  return {
    rows: rows, cats: cats, dues: dues, salary: salary, nextSalary: iso(ns),
    providers: get('Settings').slice(1).map(function (r) { return String(r[5]).trim(); }).filter(String),
    labels: Object.keys(TYPES).reduce(function (o, k) { o[k] = TYPES[k].label; return o; }, {}),
    today: iso(today)
  };
}

/** Adds an expense, loan, BC instalment or salary row. */
const SAME_DAY = ['food', 'personal', 'home'];   // Office keeps one row per item

/** Last row dated `day` (yyyy-MM-dd), or 0. */
function dayRow_(sh, day) {
  const v = sh.getRange(1, 2, sh.getLastRow(), 1).getValues();
  const tz = SpreadsheetApp.openById(SS_ID).getSpreadsheetTimeZone();
  for (let i = v.length - 1; i > 0; i--) {
    const d = parseDate_(v[i][0]);
    if (d && Utilities.formatDate(d, tz, 'yyyy-MM-dd') === day) return i + 1;
  }
  return 0;
}
/** Appends a sum to a cell's existing formula or number. */
function joinSum_(formula, value, expr) { return (formula || '=' + value) + '+' + expr; }

function addEntry(p) {
  const k = String(p && p.kind), name = sheetName_(k);
  if (!name) throw new Error('Pick what you are adding.');
  const expr = String(p.amount).replace(/[\s,]/g, '');
  const amount = calc_(expr);
  if (!(amount > 0)) throw new Error('Enter an amount greater than 0.');
  const cell = /[+\-*\/(]/.test(expr) ? '=' + expr : amount; // keep the sum visible in the sheet
  const ds = String(p.date || '').split('-');
  if (ds.length !== 3) throw new Error('Pick a date.');
  const date = new Date(+ds[0], +ds[1] - 1, +ds[2]);
  const desc = String(p.desc || '').trim(), cat = String(p.cat || '').trim();
  if (TYPES[k] && !desc) throw new Error('Add a description.');
  if (k === 'ploan' && !desc) throw new Error('Enter the person.');
  if (k === 'dloan' && !cat) throw new Error('Pick a provider.');

  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.openById(SS_ID).getSheetByName(name);
    if (!sh) throw new Error('Sheet not found: ' + name);
    const hit = SAME_DAY.indexOf(k) >= 0 ? dayRow_(sh, p.date) : 0;
    if (hit) {
      const item = sh.getRange(hit, 3), total = sh.getRange(hit, 5), category = sh.getRange(hit, 4);
      if (!total.isBlank() && p.merge !== false) {
        const sum = joinSum_(total.getFormula(), total.getValue(), expr);
        item.setValue(item.isBlank() ? desc : item.getValue() + ' + ' + desc);
        total.setValue(sum);
        if (category.isBlank()) category.setValue(cat);
        SpreadsheetApp.flush();
        return { ok: true, row: hit };
      }
    }
    // an empty row already dated for this day is filled rather than skipped
    const row = hit && sh.getRange(hit, 5).isBlank() ? hit : nextRow_(sh, AMTCOL[k] || 5);
    if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 1);
    const s = function (c, v) { sh.getRange(row, c).setValue(v); };
    const sr = sh.getRange(row, 1);
    if (sr.isBlank()) sr.setValue((Number(sh.getRange(row - 1, 1).getValue()) || 0) + 1);
    s(2, date); fmtDate_(sh.getRange(row, 2));

    if (TYPES[k]) { s(3, desc); s(4, cat); s(5, cell); }
    else if (k === 'dloan') { s(3, cat); s(4, cell); }            // charges/credit/status stay as your formulas
    else if (k === 'ploan') { s(4, desc); s(5, cell); put_(sh, row, 7, amount); put_(sh, row, 8, 'Unpaid'); }
    else if (k === 'bc') {
      s(5, cell);
      const c = sh.getRange(row, 3);
      if (c.isBlank()) c.setValue((Number(sh.getRange(row - 1, 3).getValue()) || 0) + 1);
    } else {                                                          // salary: E, F, H remain formulas
      s(3, desc || 'Salary'); s(4, cell);
      if (Number(p.opening) > 0) put_(sh, row, 7, Number(p.opening));
    }
    SpreadsheetApp.flush();
    return { ok: true, row: row };
  } finally { lock.releaseLock(); }
}

/** Marks a digital loan, a loan from a person, or a university instalment as paid today. */
function markPaid(p) {
  const names = { dloan: 'Digital Loans', ploan: 'Loan From Persons', fee: 'University Fee' };
  const k = p && p.kind, r = Number(p && p.row);
  if (!names[k] || !(r > 1)) throw new Error('Unknown item.');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.openById(SS_ID).getSheetByName(names[k]);
    const v = sh.getRange(r, 1, 1, 11).getValues()[0], today = today_();
    const d = function (c) { const x = sh.getRange(r, c); x.setValue(today); fmtDate_(x); };
    let amt;
    if (k === 'dloan') {
      if (typeof v[3] !== 'number' || !unpaid_(v[10])) throw new Error('Already paid.');
      amt = Number(v[6]) || v[3]; d(8); put_(sh, r, 9, amt); put_(sh, r, 10, 0); put_(sh, r, 11, 'Paid');
    } else if (k === 'ploan') {
      if (typeof v[4] !== 'number' || String(v[2]).trim()) throw new Error('Already paid.');
      amt = v[4]; d(3); put_(sh, r, 6, amt); put_(sh, r, 7, 0); put_(sh, r, 8, 'Paid');
    } else {
      if (Number(v[8]) > 0) throw new Error('Already paid.');
      amt = feeAmt_(v, today); d(2); sh.getRange(r, 9).setValue(amt); put_(sh, r, 10, 0);
    }
    SpreadsheetApp.flush();
    return { ok: true, amount: amt };
  } finally { lock.releaseLock(); }
}
