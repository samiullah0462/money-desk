/* Mobile view for Money Desk. Data comes from the Netlify relay. */

import { api } from './api.js';
import { calc } from './calc.js';
import {
  COL, KINDS, rs, esc, css, monthName, prevMonth, fmt,
  summarize, drawCharts, killCharts, duesMarkup
} from './shared.js';

if (window.innerWidth >= 1100 && !sessionStorage.getItem('mdForceMobile')) {
  location.replace('./desktop.html');
}

const $ = (s) => document.querySelector(s);
let D = null, type = 'food';

function toast(m) {
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- load ---------- */
function load() {
  api('getData')
    .then((d) => { D = d; init(); })
    .catch((e) => {
      $('#body').innerHTML =
        '<div class="err">Could not read the sheet: ' + esc(e.message || e) + '</div>';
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
    '<div class="big">' + rs(total) + '</div></div><small class="delta">' +
    (delta === null ? 'No data for last month' : '<span>' + (delta > 0 ? '▲ ' : '▼ ') +
      Math.abs(delta).toFixed(0) + '% vs ' + monthName(pm) + '</span>') + '</small></div>';
  h += '<div class="kpis">' +
    kpi('Daily average', rs(total / Math.max(days, 1)), '--brand', 0) +
    kpi('Top category', total ? D.labels[top] + ' · ' + rs(by[top]) : '—', COL[top] || '--brand', total ? (by[top] / total) * 100 : 0) +
    kpi('Left from net salary', hasSalary ? rs(left) : '—', left < 0 ? '--bad' : '--good', hasSalary && net ? Math.min(100, (total / net) * 100) : 0) +
    kpi('Next salary', nsTxt, '--brand', 0) + '</div>';

  if (!rows.length) {
    h += '<div class="empty">No expenses recorded for this month yet.</div>';
    $('#body').innerHTML = h;
    killCharts();
    return;
  }

  h += '<div class="grid">' +
    '<div class="card"><h2>By type</h2><div class="chart"><canvas id="c1"></canvas></div></div>' +
    '<div class="card"><h2>Top categories</h2><div class="chart"><canvas id="c2"></canvas></div></div>' +
    '<div class="card wide"><h2>Daily spending</h2><div class="chart"><canvas id="c3"></canvas></div></div>' +
    '<div class="card wide"><h2>Last 6 months</h2><div class="chart"><canvas id="c4"></canvas></div></div>' +
    '<div class="card wide"><h2>Latest transactions</h2><ul class="list">' +
    rows.slice().sort((a, b) => b.d.localeCompare(a.d)).slice(0, 15).map((r) =>
      '<li><span class="dot" style="background:var(' + COL[r.t] + ')"></span><div class="t"><div>' + esc(r.n) +
      '</div><small>' + r.d.slice(8) + ' ' + new Date(r.d).toLocaleString('en', { month: 'short' }) +
      ' · ' + esc(r.c || D.labels[r.t]) + '</small></div><b>' + rs(r.a) + '</b></li>').join('') +
    '</ul></div></div>';
  $('#body').innerHTML = h;
  const dl = document.querySelector('.hero small:last-child span');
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
  $('#lamt').textContent = K.a || 'Amount (Rs)';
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
  const done = () => { btn.disabled = false; btn.textContent = 'Save'; };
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
  $('#duebody').innerHTML = duesMarkup(D);
}

$('#duebody').addEventListener('click', async (e) => {
  const b = e.target.closest('.pay');
  if (!b) return;
  if (!b.dataset.arm) {
    b.dataset.arm = 1;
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

/* ---------- tabs ---------- */
document.querySelector('nav').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  document.querySelectorAll('nav button').forEach((x) => x.setAttribute('aria-selected', x === b));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === b.dataset.v));
  if (D) {
    if (b.dataset.v === 'dash') render();
    if (b.dataset.v === 'dues') renderDues();
  }
  window.scrollTo(0, 0);
});

load();
