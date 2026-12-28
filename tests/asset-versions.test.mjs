import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('local JS and CSS keep a matching content hash in ?v=', () => {
  const run = spawnSync(process.execPath, ['scripts/stamp-asset-versions.mjs', '--check'], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, run.stderr || run.stdout);
});

test('commercial pages, alta, agenda and booking load versioned local assets', () => {
  const pages = [
    'index.html',
    'precios/index.html',
    'preguntas/index.html',
    'que-incluye/index.html',
    'alta/index.html',
    'app/index.html',
    'reservar.html',
    'cita.html',
  ];
  for (const page of pages) {
    const html = readFileSync(resolve(root, page), 'utf8');
    const local = [...html.matchAll(/\b(?:href|src)="([^"]+\.(?:css|js)(?:\?[^"]*)?)"/g)].map((m) => m[1]);
    assert.ok(local.length > 0, page + ' no carga CSS o JS local');
    for (const spec of local) {
      if (/^https?:/i.test(spec)) continue;
      assert.match(spec, /\?v=[a-f0-9]{10}$/, page + ' deja sin versión ' + spec);
    }
  }
});
