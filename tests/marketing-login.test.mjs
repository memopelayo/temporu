import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pages = [
  'index.html',
  'precios/index.html',
  'preguntas/index.html',
  'que-incluye/index.html',
];

test('commercial menus end with a separated Iniciar sesión link to the agenda', () => {
  for (const page of pages) {
    const html = readFileSync(resolve(root, page), 'utf8');
    const drop = html.match(/<nav class="menu-drop"[\s\S]*?<\/nav>/);
    assert.ok(drop, page + ' no trae menú de celular');
    assert.match(drop[0], /Preguntas frecuentes[\s\S]*menu-login[\s\S]*Iniciar sesión/);
    assert.match(drop[0], /href="\/app\/"/);
    assert.match(html, /<nav class="menu"[\s\S]*menu-login[\s\S]*Iniciar sesión/);
  }
  const css = readFileSync(resolve(root, 'assets/marketing-v1.css'), 'utf8');
  assert.match(css, /\.menu-drop a\.menu-login/);
  assert.match(css, /border-radius:999px/);
  assert.match(css, /#F3F1EA/);
  assert.match(css, /#1B4332/);
});
