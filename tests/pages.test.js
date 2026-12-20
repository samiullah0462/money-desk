import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const mobile = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const script = fs.readFileSync(new URL('../mobile.js', import.meta.url), 'utf8');

test('mobile view uses the static API client instead of google.script.run', () => {
  assert.doesNotMatch(mobile, /google\.script\.run/);
  assert.match(mobile, /src="\.\/mobile\.js"/);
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
