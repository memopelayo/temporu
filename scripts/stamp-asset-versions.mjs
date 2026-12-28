#!/usr/bin/env node
/**
 * Estampa ?v=<hash> en JS y CSS locales para que GitHub Pages y el celular
 * no se queden con archivos viejos. El hash ignora los propios ?v=, así
 * se puede volver a correr sin cambiar el resultado si nada más cambió.
 *
 *   node scripts/stamp-asset-versions.mjs          escribe las versiones
 *   node scripts/stamp-asset-versions.mjs --check  falla si hay alguna desfasada
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');
const SKIP_DIRS = new Set([
  '.git', 'node_modules', 'scripts', 'tests', 'supabase', 'cloudflare', 'ops', '.github',
]);
const VERSION_RE = /\?v=[^"'`\s]*/g;
const HASH_LEN = 10;

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name) || name.startsWith('.')) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

function stripVersions(text) {
  return String(text).replace(VERSION_RE, '');
}

function hashFile(file) {
  const raw = readFileSync(file);
  const ext = extname(file).toLowerCase();
  const payload = (ext === '.js' || ext === '.mjs' || ext === '.css' || ext === '.html')
    ? stripVersions(raw.toString('utf8'))
    : raw;
  return createHash('sha256').update(payload).digest('hex').slice(0, HASH_LEN);
}

function isLocalAsset(spec) {
  const clean = String(spec || '').split('#')[0];
  if (!clean || /^(https?:|data:|mailto:|\/\/)/i.test(clean)) return false;
  const path = clean.split('?')[0];
  return /\.(js|mjs|css)$/i.test(path);
}

function resolveLocal(fromFile, spec) {
  const path = String(spec).split('#')[0].split('?')[0];
  if (path.startsWith('/')) return resolve(ROOT, '.' + path);
  return resolve(dirname(fromFile), path);
}

function withVersion(spec, version) {
  const hash = spec.includes('#') ? spec.slice(spec.indexOf('#')) : '';
  const withoutHash = hash ? spec.slice(0, spec.indexOf('#')) : spec;
  const base = withoutHash.split('?')[0];
  return base + '?v=' + version + hash;
}

const files = walk(ROOT);
const hashes = new Map();
for (const file of files) {
  const ext = extname(file).toLowerCase();
  if (ext === '.js' || ext === '.mjs' || ext === '.css') hashes.set(file, hashFile(file));
}

function versionFor(fromFile, spec) {
  if (!isLocalAsset(spec)) return null;
  const target = resolveLocal(fromFile, spec);
  if (!target.startsWith(ROOT + sep) && target !== ROOT) return null;
  if (!existsSync(target) || !statSync(target).isFile()) return null;
  if (!hashes.has(target)) hashes.set(target, hashFile(target));
  return hashes.get(target);
}

function stampHtml(file, text) {
  let next = text.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!/\brel\s*=\s*["']stylesheet["']/i.test(tag)) return tag;
    return tag.replace(/\bhref\s*=\s*(["'])([^"']+)\1/i, (full, quote, spec) => {
      const version = versionFor(file, spec);
      return version ? 'href=' + quote + withVersion(spec, version) + quote : full;
    });
  });
  next = next.replace(/<script\b[^>]*>/gi, (tag) => {
    return tag.replace(/\bsrc\s*=\s*(["'])([^"']+)\1/i, (full, quote, spec) => {
      const version = versionFor(file, spec);
      return version ? 'src=' + quote + withVersion(spec, version) + quote : full;
    });
  });
  return next;
}

function stampJs(file, text) {
  return text.replace(/\b((?:from|import)\s*\(?\s*)(["'])(\.[^"']+)\2/g, (full, lead, quote, spec) => {
    const version = versionFor(file, spec);
    return version ? lead + quote + withVersion(spec, version) + quote : full;
  });
}

const stale = [];
let written = 0;

for (const file of files) {
  const ext = extname(file).toLowerCase();
  if (ext !== '.html' && ext !== '.js') continue;
  const before = readFileSync(file, 'utf8');
  const after = ext === '.html' ? stampHtml(file, before) : stampJs(file, before);
  if (after === before) continue;
  const rel = relative(ROOT, file);
  stale.push(rel);
  if (!CHECK) {
    writeFileSync(file, after);
    written += 1;
  }
}

if (CHECK) {
  if (stale.length) {
    console.error('Hay JS o CSS con versión desfasada:');
    for (const rel of stale) console.error(' - ' + rel);
    console.error('Corre: node scripts/stamp-asset-versions.mjs');
    process.exit(1);
  }
  console.log('asset versions ok');
} else {
  console.log(written ? 'updated ' + written + ' files' : 'asset versions already current');
}
