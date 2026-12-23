/* Desktop view for Money Desk. Data comes from the Netlify relay. */

import { api } from './api.js';
import { calc } from './calc.js';
import {
  COL, KINDS, rs, esc, css, monthName, prevMonth, fmt,
  summarize, drawCharts, killCharts
} from './shared.js';

const $ = (s) => document.querySelector(s);
let D = null, type = 'food';

function toast(m) {
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}

/* Switch back to the mobile view and keep it for this tab. */
$('#mobile-link').addEventListener('click', (e) => {
  e.preventDefault();
  sessionStorage.mdForceMobile = '1';
  location.href = './index.html';
});

/* ---------- load ---------- */
function load() {
  api('getData')
    .then((d) => { D = d; init(); })
    .catch((e) => {
      const m = 'Could not read the sheet: ' + (e.message || e);
      $('#dashbody').innerHTML = '<div class="err">' + esc(m) + '</div>';
      toast(m); // visible even when the dashboard view is hidden
    });
}

function init() {
  const months = [...new Set(D.rows.map((r) => r.d.slice(0, 7)))].sort().reverse();
  const cur = D.today.slice(0, 7);
  if (!months.includes(cur)) months.unshift(cur);
  const sel = $('#month'), keep = sel.value || cur;
  sel.innerHTML = months.map((m) => '<option value="' + m + '">' + monthName(m) + '</option>').join('');
  sel.value = months.includes(keep) ? keep : months[0];
  buildKinds();
  if (!$('#date').value) $('#date').value = D.today;
  setType(type);
  render();
  renderDues();
}

/* ---------- dashboard ---------- */
function kpi(l, v, c, p) {
  return '<div class="kpi"><small>' + l + '</small><b>' + v + '</b>' +
    (p ? '<i style="--w:' + p + '%;--c:var(' + c + ')"></i>' : '') + '</div>';
}

function render() {
  const m = $('#month').value, pm = prevMonth(m);
  const s = summarize(D, m);
  const { rows, total, delta, by, dim, days, top, hasSalary, net, left, nsTxt } = s;

  let h = '<div class="hero"><div><small>Spent in ' + monthName(m) + '</small>' +
    '<div class="big">' + rs(total) + '</div></div><div class="delta">' +
    (delta === null ? 'No data for ' + monthName(pm) : '<span>' + (delta > 0 ? '▲ ' : '▼ ') +
      Math.abs(delta).toFixed(0) + '% vs ' + monthName(pm) + '</span>') + '</div></div>';
  h += '<div class="kpis">' +
    kpi('Daily average', rs(total / Math.max(days, 1)), '--brand', 0) +
    kpi('Top category', total ? D.labels[top] + ' · ' + rs(by[top]) : '—', COL[top] || '--brand', total ? (by[top] / total) * 100 : 0) +
    kpi('Left from net salary', hasSalary ? rs(left) : '—', left < 0 ? '--bad' : '--good', hasSalary && net ? Math.min(100, (total / net) * 100) : 0) +
    kpi('Next salary', nsTxt, '--brand', 0) + '</div>';

  if (!rows.length) {
    h += '<div class="card"><div class="empty">No expenses recorded for this month yet.</div></div>';
    $('#dashbody').innerHTML = h;
    killCharts();
    return;
  }

  h += '<div class="chart-grid">' +
    '<div class="card"><h2>By type</h2><div class="chart"><canvas id="c1"></canvas></div></div>' +
    '<div class="card"><h2>Top categories</h2><div class="chart"><canvas id="c2"></canvas></div></div>' +
    '<div class="card wide"><h2>Daily spending</h2><div class="chart"><canvas id="c3"></canvas></div></div>' +
    '<div class="card wide"><h2>Last 6 months</h2><div class="chart"><canvas id="c4"></canvas></div></div>' +
    '</div>';

  h += '<div class="card"><h2>Latest transactions</h2><table><thead><tr>' +
    '<th>Date</th><th>Type</th><th>Description</th><th>Category</th><th class="num">Amount</th>' +
    '</tr></thead><tbody>' +
    rows.slice().sort((a, b) => b.d.localeCompare(a.d)).slice(0, 20).map((r) =>
      '<tr><td>' + fmt(r.d) + '</td>' +
      '<td><span class="dot" style="background:var(' + COL[r.t] + ')"></span>' + esc(D.labels[r.t]) + '</td>' +
      '<td>' + esc(r.n) + '</td><td>' + esc(r.c || '—') + '</td>' +
      '<td class="num"><b>' + rs(r.a) + '</b></td></tr>').join('') +
    '</tbody></table></div>';

  $('#dashbody').innerHTML = h;
  const dl = document.querySelector('.hero .delta span');
  if (dl && delta !== null) dl.className = delta > 0 ? 'up' : 'down';
  drawCharts(D, { rows, by, month: m, dim }, Chart, css);
}

/* ---------- add form ---------- */
function buildKinds() {
  $('#kind').innerHTML = Object.keys(KINDS)
    .map((k) => '<option value="' + k + '">' + KINDS[k].l + '</option>').join('');
}

function setType(t) {
  type = t;
  const K = KINDS[t];
  $('#kind').value = t;
  $('#ldesc').hidden = !K.d;
  $('#lcat').hidden = !K.c;
  $('#lx').hidden = !K.x;
  $('#lmerge').hidden = !['food', 'personal', 'home'].includes(t);
  $('#merge').checked = true;
  $('#ldesc span').textContent = K.d || '';
  $('#lcat span').textContent = K.c || '';
  $('#lx span').textContent = K.x || '';
  $('#amt').placeholder = K.a || '0';
  const list = t === 'dloan' ? D.providers : (D.cats[t] || []);
  $('#catlist').innerHTML = list.map((c) => '<option value="' + esc(c) + '">').join('');
  $('#desc').value = t === 'salary' ? 'Salary' : '';
  $('#cat').value = t === 'dloan' ? (D.providers[0] || '') : '';
  $('#x').value = '';
}

$('#kind').addEventListener('change', (e) => setType(e.target.value));
$('#month').addEventListener('change', render);
$('#refresh').addEventListener('click', () => { toast('Refreshing…'); load(); });

$('#f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const p = {
    kind: type, date: $('#date').value, desc: $('#desc').value,
    cat: $('#cat').value, amount: $('#amt').value, opening: $('#x').value,
    merge: $('#merge').checked
  };
  const btn = $('#save');
  btn.disabled = true;
  btn.textContent = 'Saving…';
  const done = () => { btn.disabled = false; btn.textContent = 'Save entry'; };
  try {
    await api('addEntry', p);
    done();
    toast('Saved: ' + KINDS[type].l);
    $('#amt').value = '';
    if (D.labels[type]) {
      D.rows.push({ t: type, d: p.date, n: p.desc.trim(), c: p.cat.trim(), a: calc(p.amount) });
      if (p.cat.trim() && !D.cats[type].includes(p.cat.trim())) D.cats[type].push(p.cat.trim());
      $('#desc').value = '';
      $('#cat').value = '';
      render();
      $('#desc').focus();
    } else {
      load(); // loans, BC and salary change other tabs: refresh everything
    }
  } catch (err) {
    done();
    toast(err.message || 'Could not save');
  }
});

/* ---------- dues ---------- */
function renderDues() {
  const s = D.dues, sum = a => a.reduce((t, x) => t + x.a, 0);
  const table = (title, k, arr, sub) =>
    '<h2 style="margin-top:18px">' + title + ' · ' + rs(sum(arr)) + '</h2>' +
    (arr.length ?
      '<table><thead><tr><th>Who / What</th><th>Detail</th><th class="num">Amount</th><th></th></tr></thead><tbody>' +
      arr.map(x => '<tr><td><b>' + esc(x.who) + '</b></td><td>' + esc(sub(x)) + '</td><td class="num"><b>' + rs(x.a) +
      '</b></td><td class="num"><button class="pay" data-k="' + k + '" data-r="' + x.row + '">Mark paid</button></td></tr>').join('') +
      '</tbody></table>' : '<div class="empty">Nothing due.</div>');
  $('#duebody').innerHTML =
    table('Digital loans', 'dloan', s.dloans, x => 'Taken ' + fmt(x.d)) +
    table('Loans from people', 'ploan', s.ploans, x => 'Taken ' + fmt(x.d)) +
    table('University fee', 'fee', s.fees, x => 'Due ' + fmt(x.d) + (x.d < D.today ? ' · overdue' : ''));
}

$('#duebody').addEventListener('click', async (e) => {
  const b = e.target.closest('.pay');
  if (!b) return;
  if (!b.dataset.arm) {
    b.dataset.arm = '1';
    b.textContent = 'Tap to confirm';
    setTimeout(() => { delete b.dataset.arm; b.textContent = 'Mark paid'; }, 3000);
    return;
  }
  b.disabled = true;
  try {
    await api('markPaid', { kind: b.dataset.k, row: +b.dataset.r });
    const k = { dloan: 'dloans', ploan: 'ploans', fee: 'fees' }[b.dataset.k];
    D.dues[k] = D.dues[k].filter((x) => x.row !== +b.dataset.r);
    renderDues();
    toast('Marked as paid');
  } catch (err) {
    b.disabled = false;
    toast(err.message || 'Could not update');
  }
});

/* ---------- sidebar navigation ---------- */
const TITLES = {
  dash: ['Dashboard', 'Your money at a glance'],
  add: ['Add entry', 'Record a new transaction or loan'],
  dues: ['Dues', 'Outstanding loans and fees']
};

document.querySelector('.sidebar nav').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  document.querySelectorAll('.sidebar nav button').forEach((x) => x.setAttribute('aria-selected', x === b));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === 'view-' + b.dataset.v));
  const t = TITLES[b.dataset.v];
  $('#page-title').textContent = t[0];
  $('#page-sub').textContent = t[1];
  if (D) {
    if (b.dataset.v === 'dash') render();
    if (b.dataset.v === 'dues') renderDues();
  }
});

load();
