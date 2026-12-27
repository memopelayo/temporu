import test from 'node:test';
import assert from 'node:assert/strict';
import { renderCuenta } from '../app/js/alta-cuenta.js';
import { passwordRules } from '../app/js/auth.js';
import {
  altaAccountReady,
  clearedAppMetadata,
  passwordPending,
  pendingAppMetadata,
  randomSignupPassword,
  startDecision,
} from '../supabase/functions/_shared/alta-password.mjs';

const master = 'master-1';
const other = 'master-2';

test('master alta screen asks only for the client email', () => {
  const html = renderCuenta('datos', 'cliente@ejemplo.com');
  assert.match(html, /client-email/);
  assert.doesNotMatch(html, /client-pass/);
  assert.doesNotMatch(html, /type="password"/);
  assert.match(html, /teléfono/);
  assert.match(html, /6 dígitos/);
});

test('waiting screen asks for the 6-digit code and never a password', () => {
  const html = renderCuenta('espera', 'cliente@ejemplo.com');
  assert.match(html, /wait-confirm/);
  assert.match(html, /otp-code/);
  assert.match(html, /autocomplete="one-time-code"/);
  assert.match(html, /Reenviar código/);
  assert.match(html, /Corregir correo/);
  assert.doesNotMatch(html, /client-pass/);
  assert.doesNotMatch(html, /type="password"/);
  const timed = renderCuenta('espera-tiempo', 'cliente@ejemplo.com');
  assert.match(timed, /wait-timeout/);
  assert.match(timed, /otp-code/);
  assert.match(timed, /Reenviar código/);
});

test('existing confirmed account is never reset', () => {
  const row = { user_id: 'u1', master_id: master, confirmed_at: '2026-12-01T00:00:00Z' };
  const user = { email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: {} };
  assert.equal(altaAccountReady(user, row), true);
  assert.deepEqual(startDecision(row, user, master), { action: 'already_ready', userId: 'u1' });
});

test('legacy confirmed accounts without the pending flag stay ready', () => {
  const row = { user_id: 'u2', master_id: master, confirmed_at: null };
  const user = { email_confirmed_at: '2026-12-02T00:00:00Z', app_metadata: {} };
  assert.equal(passwordPending(user), false);
  assert.equal(altaAccountReady(user, row), true);
});

test('confirmed email still needs the client password, but the alta can continue', () => {
  const row = { user_id: 'u3', master_id: master, confirmed_at: null };
  const user = { email_confirmed_at: '2026-12-03T00:00:00Z', app_metadata: pendingAppMetadata() };
  assert.equal(altaAccountReady(user, row), false);
  assert.equal(passwordPending(user), true);
  assert.deepEqual(startDecision(row, user, master), { action: 'need_password', userId: 'u3' });
});

test('unconfirmed alta only resends confirmation and never takes a master password', () => {
  const row = { user_id: 'u4', master_id: master, confirmed_at: null };
  const user = { email_confirmed_at: null, app_metadata: pendingAppMetadata() };
  assert.deepEqual(startDecision(row, user, master), { action: 'resend_confirm', userId: 'u4' });
  assert.deepEqual(startDecision(null, null, master), { action: 'create' });
  assert.deepEqual(startDecision(row, user, other), { action: 'conflict' });
});

test('random server password is unseen, long, and meets the existing rules', () => {
  const password = randomSignupPassword(Uint8Array.from({ length: 32 }, (_, i) => i + 3));
  assert.equal(passwordRules(password).length, true);
  assert.equal(passwordRules(password).upper, true);
  assert.ok(password.length >= 8 && password.length <= 72);
  assert.equal(passwordPending({ app_metadata: pendingAppMetadata() }), true);
  assert.equal(passwordPending({ app_metadata: clearedAppMetadata(pendingAppMetadata()) }), false);
});

test('client phone password rules stay 8 to 72 characters with one uppercase', () => {
  assert.deepEqual(passwordRules('corta'), { length: false, upper: false });
  assert.deepEqual(passwordRules('minuscula'), { length: true, upper: false });
  assert.deepEqual(passwordRules('Mayuscula'), { length: true, upper: true });
  assert.equal(passwordRules('A' + 'a'.repeat(72)).length, false);
});
