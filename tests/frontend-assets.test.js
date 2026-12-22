const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const localPath = value => new URL(value, 'https://topstorydesk.test').pathname.replace(/^\//, '');

test('all local stylesheets and scripts referenced by the homepage exist', () => {
  const html = read('index.html');
  const assets = [
    ...[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => match[1]),
    ...[...html.matchAll(/<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["']/gi)].map(match => match[1])
  ];
  assert.ok(assets.length >= 15, 'expected the full homepage asset set');
  for (const asset of assets) {
    if (/^(?:https?:)?\/\//i.test(asset)) continue;
    assert.ok(fs.existsSync(path.join(root, localPath(asset))), 'missing homepage asset: ' + asset);
  }
});

test('every precached service-worker asset exists in the repository', () => {
  const sw = read('sw.js');
  const shell = sw.match(/const APP_SHELL=\[([\s\S]*?)\];/);
  assert.ok(shell, 'service worker app shell declaration missing');
  const assets = [...shell[1].matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1]);
  assert.ok(assets.length >= 25, 'expected the complete offline app shell');
  for (const asset of assets) {
    if (asset === '/') continue;
    assert.ok(fs.existsSync(path.join(root, localPath(a¶»§q«^