/**
 * Código de 6 dígitos del alta.
 * verifyOtp corre en un cliente Auth aislado: nunca usa ni reemplaza
 * la sesión master. El token no se registra ni se responde.
 */
import { signupResendArgs, signupConfirmRedirect } from './temporu-runtime.mjs';

// QA evaluates the documented passwordless email OTP request on a user that
// was already provisioned by the master. Do not open public registration or
// silently retry with a second request (which would invalidate the first OTP).
// Keep the existing production sender until QA end-to-end is verified.
export async function sendPendingSignupOtp(auth, runtime, email) {
  if (runtime?.kind === 'qa') {
    return auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: signupConfirmRedirect(runtime) },
    });
  }
  if (runtime?.kind === 'production') return auth.resend(signupResendArgs(runtime, email));
  throw new Error('Unknown Temporu project');
}

export const ISOLATED_OTP_AUTH = Object.freeze({
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
  storageKey: 'temporu-alta-otp-isolated',
});

export function normalizeOtp(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 6);
}

export function otpOk(value) {
  return /^\d{6}$/.test(normalizeOtp(value));
}

export function isolatedClientOptions() {
  return { auth: { ...ISOLATED_OTP_AUTH } };
}

export async function verifySignupOtp(auth, email, token) {
  const code = normalizeOtp(token);
  if (!otpOk(code)) {
    return { ok: false, invalid: true, message: 'Escribe los 6 dígitos del correo.' };
  }
  let result;
  try {
    result = await auth.verifyOtp({ email, token: code, type: 'email' });
  } catch (error) {
    try { await auth.signOut({ scope: 'local' }); } catch (_) { /* isolated */ }
    return { ok: false, error };
  }
  try { await auth.signOut({ scope: 'local' }); } catch (_) { /* isolated session is discarded */ }
  if (!result || result.error || !result.data || !result.data.user) {
    return { ok: false, error: result && result.error };
  }
  return { ok: true, user: result.data.user };
}

