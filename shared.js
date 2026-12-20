/* Money Desk — helpers shared by the mobile and desktop views. */

export const COL = { food: '--food', office: '--office', personal: '--personal', home: '--home' };

export const KINDS = {
  food:     { l: 'Food expense',    d: 'Description', c: 'Category' },
  office:   { l: 'Office expense',  d: 'Description', c: 'Category' },
  personal: { l: 'Personal expense', d: 'Description', c: 'Type' },
  home:     { l: 'Home expense',    d: 'Description', c: 'Type' },
  dloan:    { l: 'Digital loan', c: 'Provider', a: 'Loan amount (Rs)' },
  ploan:    { l: 'Loan from a person', d: 'Person', a: 'Loan amount (Rs)' },
  bc:       { l: 'BC savings instalment' },
  salary:   { l: 'Salary', d: 'Description', x: 'Opening balance (Rs, optional)' }
};

export const rs = n => 'Rs ' + Math.round(n).toLocaleString('en-PK');

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export const monthName = m => {
  const [y, mo] = m.split('-');
  return new Date(y, mo - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' });
};

export const prevMonth = m => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 2, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
};

export const fmt = d => d.slice(8) + ' ' + new Date(d + 'T12:00:00').toLocaleString('en', { month: 'short' });

export function summarize(D, month) {
  const pm = prevMonth(month);
  const rows = D.rows.filter(r => r.d.startsWith(month));
  const prev = D.rows.filter(r => r.d.startsWith(pm));
  const sum = a => a.reduce((s, r) => s + r.a, 0);
  const total = sum(rows), ptotal = sum(prev);
  const by = {};
  Object.keys(D.labels).forEach(k => { by[k] = sum(rows.filter(r => r.t === k)); });
  const [y, mo] = month.split('-').map(Number);
  const dim = new Date(y, mo, 0).getDate();
  const days = month === D.today.slice(0, 7) ? +D.today.slice(8) : dim;
  const delta = ptotal ? ((total - ptotal) / ptotal * 100) : null;
  const top = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
  const sl = D.salary.filter(x => x.d.startsWith(month));
  const net = sl.reduce((t, x) => t + x.net, 0);
  const left = net - total;
  let nsTxt = '—';
  if (D.nextSalary) {
    const n = Math.round((new Date(D.nextSalary) - new Date(D.today)) / 864e5);
    nsTxt = (n > 0 ? n + ' days' : n === 0 ? 'Today' : 'Due') + ' · ' + fmt(D.nextSalary);
  }
  return { rows, prev, total, ptotal, delta, by, dim, days, top, hasSalary: sl.length > 0, net, left, nsTxt };
}

let charts = [];

export function killCharts() {
  charts.forEach(c => c.destroy());
  charts = [];
}

export function drawCharts(D, ctx, ChartCtor, cssFn) {
  killCharts();
  const { rows, by, month, dim } = ctx;
  const Chart = ChartCtor;
  Chart.defaults.color = cssFn('--mute');
  Chart.defaults.font.family = 'Manrope,system-ui,sans-serif';
  Chart.defaults.borderColor = cssFn('--line');
  const keys = Object.keys(by).filter(k => by[k] > 0), common = { responsive: true, maintainAspectRatio: false };

  charts.push(new Chart(document.querySelector('#c1'), {
    type: 'doughnut',
    data: { labels: keys.map(k => D.labels[k]), datasets: [{ data: keys.map(k => by[k]), backgroundColor: keys.map(k => cssFn(COL[k])), borderWidth: 0 }] },
    options: { ...common, cutout: '62%', plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => ' ' + rs(c.parsed) } } } }
  }));

  const cat = {};
  rows.forEach(r => { const k = r.c || D.labels[r.t]; cat[k] = (cat[k] || 0) + r.a; });
  const top = Object.entries(cat).sort((a, b) => b[1] - a[1]).slice(0, 6);
  charts.push(new Chart(document.querySelector('#c2'), {
    type: 'bar',
    data: { labels: top.map(t => t[0]), datasets: [{ data: top.map(t => t[1]), backgroundColor: cssFn('--brand'), borderRadius: 6 }] },
    options: { ...common, indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + rs(c.parsed.x) } } } }
  }));

  const day = Array(dim).fill(0);
  rows.forEach(r => { day[+r.d.slice(8) - 1] += r.a; });
  charts.push(new Chart(document.querySelector('#c3'), {
    type: 'bar',
    data: { labels: day.map((_, i) => i + 1), datasets: [{ data: day, backgroundColor: cssFn('--brand'), borderRadius: 4 }] },
    options: {
      ...common,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + rs(c.parsed.y) } } },
      scales: { y: { ticks: { callback: v => v >= 1000 ? v / 1000 + 'k' : v } }, x: { grid: { display: false } } }
    }
  }));

  const ms = [month];
  for (let i = 0; i < 5; i++) ms.unshift(prevMonth(ms[0]));
  const ks = Object.keys(D.labels);
  charts.push(new Chart(document.querySelector('#c4'), {
    type: 'bar',
    data: {
      labels: ms.map(x => new Date(x + '-01').toLocaleString('en', { month: 'short' })),
      datasets: ks.map(k => ({ label: D.labels[k], backgroundColor: cssFn(COL[k]), data: ms.map(x => D.rows.filter(r => r.t === k && r.d.startsWith(x)).reduce((s, r) => s + r.a, 0)) }))
    },
    options: {
      ...common,
      plugins: { tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + rs(c.parsed.y) } } },
      scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: v => v >= 1000 ? v / 1000 + 'k' : v } } }
    }
  }));
  return charts;
}

export function duesMarkup(D) {
  const s = D.dues, sum = a => a.reduce((t, x) => t + x.a, 0);
  const grp = (title, k, arr, sub) => '<p class="sub">' + title + ' · ' + rs(sum(arr)) + '</p>' + (arr.length ?
    '<div class="card"><ul class="list">' + arr.map(x => '<li><div class="t"><div>' + esc(x.who) + '</div><small>' + sub(x) + '</small></div><b>' + rs(x.a) +
    '</b><button class="pay" data-k="' + k + '" data-r="' + x.row + '">Mark paid</button></li>').join('') + '</ul></div>' : '<div class="empty">Nothing due.</div>');
  return grp('Digital loans', 'dloan', s.dloans, x => 'Taken ' + fmt(x.d)) +
    grp('Loans from people', 'ploan', s.ploans, x => 'Taken ' + fmt(x.d)) +
    grp('University fee', 'fee', s.fees, x => 'Due ' + fmt(x.d) + (x.d < D.today ? ' · overdue' : ''));
}
