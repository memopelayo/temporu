import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ISOLATED_OTP_AUTH,
  isolatedClientOptions,
  normalizeOtp,
  otpOk,
  verifySignupOtp,
  sendPendingSignupOtp,
} from '../supabase/functions/_shared/alta-otp.mjs';
import { normalizeOtp as normalizeUiOtp, otpOk as uiOtpOk } from '../app/js/alta-otp.js';
import { signupResendArgs, temporuRuntime, authMailRecipientAllowed } from '../supabase/functions/_shared/temporu-runtime.mjs';

const prod = temporuRuntime('https://akykvhposjgtfuferewp.supabase.co');

test('QA OTP uses existing-user-only signInWithOtp and never automatically resends', async () => {
  const qa = temporuRuntime('https://rtvtfhdwfemyjfqjpnrm.supabase.co');
  const calls = [];
  const expectedError = { code: 'over_email_send_rate_limit' };
  const auth = {
    signInWithOtp: async (args) => { calls.push(['otp', args]); return { error: expectedError }; },
    resend: async (args) => { calls.push(['resend', args]); return { error: null }; },
  };
  const out = await sendPendingSignupOtp(auth, qa, 'fixture@example.invalid');
  assert.equal(out.error, expectedError);
  assert.deepEqual(calls, [['otp', { email: 'fixture@example.invalid', options: {
    shouldCreateUser: false, emailRedirectTo: qa.origin + '/alta/confirmacion.html',
  } }]]);
  calls.length = 0;
  await sendPendingSignupOtp(auth, prod, 'fixture@example.invalid');
  assert.deepEqual(calls, [['resend', signupResendArgs(prod, 'fixture@example.invalid')]]);
  calls.length = 0;
  await assert.rejects(sendPendingSignupOtp(auth, null, 'fixture@example.invalid'), /Unknown Temporu project/);
  assert.equal(calls.length, 0);
});

test('OTP helpers keep a contiguous 6-digit code and drop spaces or punctuation', () => {
  assert.equal(normalizeOtp('12 34 56'), '123456');
  assert.equal(normalizeOtp('12-34-56 extra'), '123456');
  assert.equal(otpOk('123456'), true);
  assert.equal(otpOk('12345'), false);
  assert.equal(otpOk('abcdef'), false);
  assert.equal(normalizeUiOtp(' 987654 '), '987654');
  assert.equal(uiOtpOk('987654'), true);
});

test('isolated OTP client never persists or detects a session in the URL', () => {
  assert.equal(ISOLATED_OTP_AUTH.persistSession, false);
  assert.equal(ISOLATED_OTP_AUTH.autoRefreshToken, false);
  assert.equal(ISOLATED_OTP_AUTH.detectSessionInUrl, false);
  assert.equal(ISOLATED_OTP_AUTH.storageKey, 'temporu-alta-otp-isolated');
  assert.notEqual(ISOLATED_OTP_AUTH.storageKey, 'temporu-initial-password-isolated');
  assert.deepEqual(isolatedClientOptions().auth.storageKey, 'temporu-alta-otp-isolated');
});

test('verifySignupOtp uses the documented email verification type, signs out locally, and never returns tokens', async () => {
  const calls = [];
  const auth = {
    verifyOtp: async (args) => {
      calls.push(['verify', args]);
      return { data: { user: { id: 'client-1' }, session: { access_token: 'secret-token' } }, error: null };
    },
    signOut: async (args) => { calls.push(['signOut', args]); return { error: null }; },
  };
  const result = await verifySignupOtp(auth, 'cliente@ejemplo.com', '12 34 56');
  assert.equal(result.ok, true);
  assert.equal(result.user.id, 'client-1');
  assert.equal(result.session, undefined);
  assert.equal(JSON.stringify(result).includes('secret-token'), false);
  assert.deepEqual(calls, [
    ['verify', { email: 'cliente@ejemplo.com', token: '123456', type: 'email' }],
    ['signOut', { scope: 'local' }],
  ]);
});

test('invalid or expired OTP still discards the isolated session', async () => {
  const calls = [];
  const auth = {
    verifyOtp: async () => ({ data: { user: null }, error: { message: 'Token has expired or is invalid' } }),
    signOut: async (args) => { calls.push(args); return { error: null }; },
  };
  const result = await verifySignupOtp(auth, 'cliente@ejemplo.com', '000000');
  assert.equal(result.ok, false);
  assert.deepEqual(calls, [{ scope: 'local' }]);
  const short = await verifySignupOtp(auth, 'cliente@ejemplo.com', '12');
  assert.equal(short.invalid, true);
});

test('production signup resend always redirects to confirmacion, never /app/', () => {
  const args = signupResendArgs(prod, 'cliente@ejemplo.com');
  assert.equal(args.options.emailRedirectTo, 'https://temporu.com/alta/confirmacion.html');
});

test('Auth templates keep Brand A colors, Spanish subjects, and an unsplit OTP', () => {
  const mapping = JSON.parse(readFileSync(new URL('../supabase/templates/auth-mapping.json', import.meta.url), 'utf8'));
  assert.equal(mapping.siteUrl, 'https://temporu.com');
  assert.deepEqual(mapping.redirectUrls, [
    'https://temporu.com/alta/confirmacion.html',
    'https://temporu.com/alta/recuperar.html',
  ]);
  const confirm = readFileSync(new URL('../supabase/templates/confirm_signup.html', import.meta.url), 'utf8');
  assert.match(confirm, /\{\{ \.Token \}\}/);
  assert.equal((confirm.match(/\{\{ \.Token \}\}/g) || []).length >= 2, true);
  assert.doesNotMatch(confirm, /\{\{ \.Token \}\}\s*<\/(span|td)>[\s\S]*<span/);
  assert.match(confirm, /letter-spacing:0\.28em/);
  assert.match(confirm, /#F9F9F7/);
  assert.match(confirm, /#1B4332/);
  assert.match(confirm, /#D4AF6A/);
  assert.match(confirm, /Plus Jakarta Sans/);
  const recovery = readFileSync(new URL('../supabase/templates/recovery.html', import.meta.url), 'utf8');
  assert.match(recovery, /\{\{ \.ConfirmationURL \}\}/);
  assert.match(recovery, /Crear mi contraseña/);
  for (const file of ['email_change.html', 'invite.html']) {
    const html = readFileSync(new URL('../supabase/templates/' + file, import.meta.url), 'utf8');
    assert.match(html, /\{\{ \.ConfirmationURL \}\}/);
    assert.match(html, /#1B4332/);
    assert.match(html, /lang="es-MX"/);
  }
  assert.match(confirm, /border-radius:10px/);
  const mascots = {
    confirm_signup: 'mascota-avisos-email.png',
    recovery: 'mascota-maletin-email.png',
    email_change: 'mascota-libro-email.png',
    invite: 'mascota-cafe-email.png',
  };
  for (const [file, mascot] of Object.entries(mascots)) {
    const html = readFileSync(new URL('../supabase/templates/' + file + '.html', import.meta.url), 'utf8');
    assert.match(html, new RegExp(mascot.replace('.', '\\.')));
  }
  const subjects = Object.fromEntries(mapping.templates.map((row) => [row.key, row.subject]));
  assert.equal(subjects.confirm_signup, 'Tu código de verificación de Temporu');
  assert.equal(subjects.recovery, 'Crea tu contraseña de Temporu');
});

test('alta scripts cache-bust the OTP module chain so a stale supabase adapter cannot drop the token', () => {
  const alta = readFileSync(new URL('../alta/index.html', import.meta.url), 'utf8');
  const admin = readFileSync(new URL('../app/js/admin.js', import.meta.url), 'utf8');
  const dataIndex = readFileSync(new URL('../app/js/data/index.js', import.meta.url), 'utf8');
  const adapter = readFileSync(new URL('../app/js/data/supabase.js', import.meta.url), 'utf8');
  assert.match(alta, /admin\.js\?v=20261227c/);
  assert.match(admin, /alta-otp\.js\?v=20261227a/);
  assert.match(admin, /data\/index\.js\?v=20261227c/);
  assert.match(dataIndex, /supabase\.js\?v=20261227c/);
  assert.match(adapter, /payload\.token/);
  assert.match(admin, /provisionClient\('verify', \{ email: cuentaEmail, token \}\)/);
  assert.doesNotMatch(admin, /input\.value = ''/);
});

test('confirmation and recovery pages stay noindex and do not send clients to an empty agenda', () => {
  const confirmPage = readFileSync(new URL('../alta/confirmacion.html', import.meta.url), 'utf8');
  const recoverPage = readFileSync(new URL('../alta/recuperar.html', import.meta.url), 'utf8');
  const confirmJs = readFileSync(new URL('../app/js/confirmacion-page.js', import.meta.url), 'utf8');
  assert.match(confirmPage, /noindex, nofollow/);
  assert.match(recoverPage, /noindex, nofollow/);
  assert.match(confirmJs, /código de 6 dígitos/);
  assert.match(confirmJs, /\/alta\/recuperar\.html/);
  assert.doesNotMatch(confirmJs, /No hay negocios disponibles/);
});

test('QA Auth email requires an exact authorized recipient, production remains enabled, unknown runtime denies', () => {
  const qa=temporuRuntime('https://rtvtfhdwfemyjfqjpnrm.supabase.co');
  const prod=temporuRuntime('https://akykvhposjgtfuferewp.supabase.co');
  assert.equal(authMailRecipientAllowed(qa,'qa@example.com',''),false);
  assert.equal(authMailRecipientAllowed(qa,'qa@example.com','QA@example.com,second@example.com'),true);
  assert.equal(authMailRecipientAllowed(qa,'other@example.com','qa@example.com'),false);
  assert.equal(authMailRecipientAllowed(prod,'client@example.com',''),true);
  assert.equal(authMailRecipientAllowed(null,'qa@example.com','qa@example.com'),false);
});

test('Edge gates all Auth-email actions before dispatch and does not claim setup delivery after a failure', () => {
 const edge=readFileSync(new URL('../supabase/functions/alta-cliente/index.ts',import.meta.url),'utf8');
 const gate=edge.indexOf("['start','resend','verify'].includes(action)");
 assert.ok(gate>=0 && gate<edge.indexOf("if (action === 'start') return start"));
 assert.match(edge,/authMailRecipientAllowed\(runtime, email, combinedQaAllowlist\(Deno\.env\.get\('QA_EMAIL_ALLOWLIST'\), Deno\.env\.get\('QA_EMAIL_ALLOWLIST_EXTRA'\)\)\)/);
 assert.equal((edge.match(/if \(setup\.status !== 200\) return passwordDeliveryFailed\(\)/g)||[]).length,2);
 assert.match(edge,/El correo ya se confirmó, pero no pudimos enviar la liga/);
});

