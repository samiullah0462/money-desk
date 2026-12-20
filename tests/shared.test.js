import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rs, esc, monthName, prevMonth, fmt, summarize, drawCharts, killCharts
} from '../public/shared.js';

const D = {
  today: '2026-12-20',
  nextSalary: '2027-01-05',
  labels: { food: 'Food', office: 'Office', personal: 'Personal', home: 'Home' },
  rows: [
    { t: 'food', d: '2026-12-01', n: 'Lunch', c: 'Cafe', a: 100 },
    { t: 'food', d: '2026-12-20', n: 'Dinner', c: 'Cafe', a: 200 },
    { t: 'office', d: '2026-12-05', n: 'Taxi', c: 'Travel', a: 300 },
    { t: 'personal', d: '2026-11-10', n: 'Gift', c: 'Gifts', a: 400 }
  ],
  salary: [{ d: '2026-12-01', base: 5000, net: 4500 }]
};

test('rs formats an amount for Pakistani rupees', () => {
  assert.equal(rs(1234), 'Rs 1,234');
});

test('esc escapes HTML-significant characters', () => {
  assert.equal(esc('<a & "b">'), '&lt;a &amp; &quot;b&quot;&gt;');
});

test('monthName renders a long month and year', () => {
  assert.equal(monthName('2026-12'), 'December 2026');
});

test('prevMonth crosses a year boundary', () => {
  assert.equal(prevMonth('2026-01'), '2025-12');
});

test('fmt renders a short day and month', () => {
  assert.equal(fmt('2026-12-20'), '20 Dec');
});

test('summarize uses hand-checked December totals', () => {
  const s = summarize(D, '2026-12');
  assert.equal(s.total, 600);
  assert.equal(s.ptotal, 400);
  assert.equal(s.delta, 50);
  assert.equal(s.by.food, 300);
  assert.equal(s.by.office, 300);
  assert.equal(s.dim, 31);
  assert.equal(s.days, 20);
  assert.equal(s.net, 4500);
  assert.equal(s.left, 3900);
  assert.equal(s.hasSalary, true);
  assert.equal(s.nsTxt, '16 days · 05 Jan');
});

test('killCharts destroys the charts created by drawCharts', () => {
  const destroyed = [];
  class FakeChart {
    constructor() { this.destroy = () => destroyed.push(1); }
  }
  FakeChart.defaults = { color: '', font: {}, borderColor: '' };
  globalThis.document = { querySelector: () => ({}) };
  try {
    const s = summarize(D, '2026-12');
    drawCharts(D, { rows: s.rows, by: s.by, month: '2026-12', dim: s.dim }, FakeChart, () => '#000');
    killCharts();
    assert.equal(destroyed.length, 4);
  } finally {
    delete globalThis.document;
    killCharts();
  }
});
