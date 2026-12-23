import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const mobile = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const script = fs.readFileSync(new URL('../public/mobile.js', import.meta.url), 'utf8');

test('mobile view uses the static API client instead of google.script.run', () => {
  assert.doesNotMatch(mobile, /google\.script\.run/);
  assert.match(mobile, /type="module" src="\.\/mobile\.js"/);
  assert.doesNotMatch(script, /google\.script\.run/);
  assert.match(script, /from '\.\/api\.js'/);
  assert.match(script, /from '\.\/shared\.js'/);
});

test('mobile page keeps its month, views and refresh control', () => {
  for (const id of ['month', 'refresh', 'body', 'f', 'save', 'duebody']) {
    assert.match(mobile, new RegExp('id="' + id + '"'));
  }
  assert.equal((mobile.match(/data-v="/g) || []).length, 3);
});

test('mobile refresh control reloads the sheet data', () => {
  assert.match(script, /#refresh'\)\.addEventListener\('click'[\s\S]*?load\(\)/);
});

test('wide screens open the desktop view unless mobile was forced', () => {
  assert.match(script, /innerWidth >= 1100/);
  assert.match(script, /mdForceMobile/);
  assert.match(script, /\.\/desktop\.html/);
});

const desktop = fs.readFileSync(new URL('../public/desktop.html', import.meta.url), 'utf8');
const desktopScript = fs.readFileSync(new URL('../public/desktop.js', import.meta.url), 'utf8');

test('desktop view uses the static API client instead of google.script.run', () => {
  assert.doesNotMatch(desktop, /google\.script\.run/);
  assert.doesNotMatch(desktopScript, /google\.script\.run/);
  assert.match(desktop, /type="module" src="\.\/desktop\.js"/);
  assert.match(desktopScript, /from '\.\/api\.js'/);
  assert.match(desktopScript, /from '\.\/shared\.js'/);
});

test('desktop view has sidebar navigation and dashboard containers', () => {
  for (const v of ['dash', 'add', 'dues']) {
    assert.match(desktop, new RegExp('data-v="' + v + '"'));
  }
  for (const id of ['month', 'refresh', 'dashbody', 'duebody']) {
    assert.match(desktop, new RegExp('id="' + id + '"'));
  }
  for (const id of ['c1', 'c2', 'c3', 'c4']) {
    assert.match(desktopScript, new RegExp('id="' + id + '"'));
  }
  assert.match(desktopScript, /<table/);
});

test('desktop view can switch back to the mobile view', () => {
  assert.match(desktopScript, /sessionStorage\.mdForceMobile\s*=\s*'1'/);
  assert.match(desktopScript, /\.\/index\.html/);
});

test('desktop layout collapses its sidebar on narrow screens', () => {
  assert.match(desktop, /@media\s*\(max-width:\s*900px\)/);
});

test('desktop refresh surfaces a sheet error even when the dashboard is hidden', () => {
  assert.match(desktopScript, /#refresh'\)\.addEventListener\('click'[\s\S]*?load\(\)/);
  assert.match(desktopScript, /\.catch\(\(e\) => \{[\s\S]*?toast\(m\)/);
});

test('Netlify publishes only browser files and routes /api/money to the function', () => {
  const toml = fs.readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  assert.match(toml, /publish\s*=\s*"public"/);
  assert.match(toml, /functions\s*=\s*"netlify\/functions"/);
  assert.match(toml, /\[\[redirects\]\][\s\S]*?from\s*=\s*"\/api\/money"[\s\S]*?to\s*=\s*"\/\.netlify\/functions\/api"[\s\S]*?status\s*=\s*200/);
});

test('the published directory contains only browser assets', () => {
  const names = fs.readdirSync(new URL('../public/', import.meta.url));
  assert.deepEqual(names.sort(), [
    'api.js', 'calc.js', 'desktop.html', 'desktop.js', 'index.html', 'mobile.js', 'shared.js'
  ]);
});
