import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deliveryAllowed,
  deliveryFlag,
  parseEmailAllowlist,
  recipientAllowlisted,
  temporuRuntime,
} from '../supabase/functions/_shared/temporu-runtime.mjs';

const qa = temporuRuntime('https://rtvtfhdwfemyjfqjpnrm.supabase.co');
const prod = temporuRuntime('https://akykvhposjgtfuferewp.supabase.co');
const allow = 'Prueba@Example.Invalid, otro@ejemplo.com';

test('QA stays blocked for general delivery even if the enable flag is true', () => {
  assert.equal(qa.deliveryEnabled, false);
  assert.equal(deliveryFlag(qa, 'true'), false);
  assert.equal(deliveryAllowed(qa, 'true', 'cliente@negocio.com', ''), false);
  assert.equal(deliveryAllowed(qa, 'true', 'cliente@negocio.com', allow), false);
});

test('QA allowlist sends only to exact case-insensitive test recipients', () => {
  assert.equal(deliveryAllowed(qa, 'true', 'prueba@example.invalid', allow), true);
  assert.equal(deliveryAllowed(qa, 'true', 'OTRO@EJEMPLO.COM', allow), true);
  assert.equal(deliveryAllowed(qa, 'false', 'prueba@example.invalid', allow), false);
  assert.equal(recipientAllowlisted('prueba@example.invalid', allow), true);
  assert.equal(recipientAllowlisted('prueba@example.invalid.evil', allow), false);
});

test('empty allowlist blocks every QA recipient', () => {
  assert.deepEqual(parseEmailAllowlist(''), []);
  assert.deepEqual(parseEmailAllowlist(' , , '), []);
  assert.equal(deliveryAllowed(qa, 'true', 'prueba@example.invalid', ''), false);
  assert.equal(deliveryAllowed(qa, 'true', 'prueba@example.invalid', '   '), false);
});

test('unknown projects fail closed even with an allowlist', () => {
  for (const value of [undefined, '', 'https://rtvtfhdwfemyjfqjpnrm.supabase.co.evil.invalid']) {
    const runtime = temporuRuntime(value);
    assert.equal(runtime, null);
    assert.equal(deliveryFlag(runtime, 'true'), false);
    assert.equal(deliveryAllowed(runtime, 'true', 'prueba@example.invalid', allow), false);
  }
});

test('production still uses the existing enable flag and does not need the QA allowlist', () => {
  assert.equal(deliveryAllowed(prod, 'true', 'cliente@negocio.com', ''), true);
  assert.equal(deliveryAllowed(prod, 'false', 'cliente@negocio.com', allow), false);
});
