import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialPassword, parseSetup, setupRedirect } from '../app/js/initial-password.js';
import { passwordRules } from '../app/js/auth.js';
import { supabaseConfig } from '../app/js/data/config.js';

const origin = 'https://temporu-booking-router-test.memopelayo.workers.dev';
const config = { url: 'https://rtvtfhdwfemyjfqjpnrm.supabase.co', anonKey: 'sb_publishable_fake_test' };

test('initial password setup is bound to matching project origin', () => {
  assert.equal(setupRedirect(config, origin), origin + '/alta/confirmacion.html');
  assert.throws(() => setupRedirect(config, 'https://temporu.com'));
  assert.throws(() => setupRedirect({ ...config, anonKey: 'sb_secret_fake' }, origin));
  assert.equal(setupRedirect(supabaseConfig, 'https://temporu.com'), 'https://temporu.com/alta/confirmacion.html');
});

test('QA static sources keep the production Supabase project only in config.js', () => {
  for (const file of ['app/js/initial-password.js', 'app/js/password-recovery.js', 'app/js/auth-origin.js']) {
    assert.equal(readFileSync(new URL('../' + file, import.meta.url), 'utf8').includes('akykvhposjgtfuferewp'), false);
  }
});

test('parse signup, invite and recovery hashes; ignore idle confirmation pages', () => {
  assert.equal(parseSetup('').kind, 'idle');
  assert.equal(parseSetup('#type=signup&error_code=otp_expired').kind, 'invalid');
  assert.equal(parseSetup('#type=magiclink&access_token=a&refresh_token=b').kind, 'invalid');
  assert.equal(parseSetup('#type=signup&token_hash=abcdefghijklmnopqrstuvwxyz').kind, 'otp');
  assert.equal(parseSetup('#type=invite&access_token=a&refresh_token=b').kind, 'session');
  assert.equal(parseSetup('#type=recovery&token_hash=abcdefghijklmnopqrstuvwxyz').type, 'recovery');
  assert.equal(parseSetup('?type=signup&error_code=otp_expired').kind, 'invalid');
  assert.equal(parseSetup('?type=signup&token_hash=abcdefghijklmnopqrstuvwxyz').kind, 'otp');
});

test('isolated session sets the client password and never uses the master storage key', async () => {
  let options;
  const calls = [];
  const factory = (_u, _k, o) => {
    options = o;
    return {
      auth: {
        setSession: async (args) => { calls.push(args); return { data: { session: {} }, error: null }; },
        updateUser: async (args) => { calls.push(args); return { error: null }; },
        signOut: async (args) => { calls.push(args); return { error: null }; },
      },
      functions: {
        invoke: async (name, args) => { calls.push([name, args]); return { data: { ok: true }, error: null }; },
      },
    };
  };
  const setup = await createInitialPassword(config, origin, factory);
  assert.equal(options.auth.persistSession, false);
  assert.equal(options.auth.detectSessionInUrl, false);
  assert.equal(options.auth.storageKey, 'temporu-initial-password-isolated');
  assert.notEqual(options.auth.storageKey, undefined);
  await setup.verify(parseSetup('#type=signup&access_token=tok&refresh_token=ref'));
  await setup.update('ClaveNueva8');
  await setup.complete();
  assert.deepEqual(calls, [
    { access_token: 'tok', refresh_token: 'ref' },
    { password: 'ClaveNueva8' },
    ['alta-cliente', { body: { action: 'complete' } }],
    { scope: 'local' },
  ]);
});

test('failed confirmation cannot set a password', async () => {
  const setup = await createInitialPassword(config, origin, () => ({
    auth: { setSession: async () => ({ error: { message: 'expired' } }) },
    functions: { invoke: async () => ({ data: { ok: true } }) },
  }));
  await assert.rejects(setup.verify({ kind: 'session', access_token: 'a', refresh_token: 'b' }), /no es válido/);
  await assert.rejects(setup.update('ClaveNueva8'), /Primero abre/);
});

test('password confirmation rules reject mismatch-length and missing uppercase', () => {
  assert.equal(passwordRules('abcdefg').length, false);
  assert.equal(passwordRules('abcdefgH').upper, true);
  assert.equal(passwordRules('ABCDEFGH').upper, true);
});
