// Isolated Supabase Auth client: never use/replace the master or owner session.
const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
const ORIGINS = Object.freeze({
  'https://rtvtfhdwfemyjfqjpnrm.supabase.co': 'https://temporu-booking-router-test.memopelayo.workers.dev',
  'https://akykvhposjgtfuferewp.supabase.co': 'https://temporu.com',
});
export function recoveryRedirect(config, origin) {
  if (ORIGINS[config?.url] !== origin || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config?.anonKey || '')) throw new Error('Entorno no disponible.');
  return origin + '/alta/recuperar.html';
}
export function parseRecovery(hash) {
  const p = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  if (p.get('error') || p.get('error_code')) return { kind: 'invalid' };
  if (p.get('type') !== 'recovery') return { kind: hash ? 'invalid' : 'request' };
  const tokenHash = p.get('token_hash');
  if (tokenHash && /^[A-Za-z0-9_-]{20,256}$/.test(tokenHash)) return { kind: 'otp', tokenHash };
  if (p.get('access_token') && p.get('refresh_token')) return { kind: 'session', access_token:p.get('access_token'), refresh_token:p.get('refresh_token') };
  return { kind: 'invalid' };
}
export async function createRecovery(config, origin, factory) {
  const redirectTo = recoveryRedirect(config, origin);
  const create = factory || (await import(SDK)).createClient;
  const client = create(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'implicit', storageKey: 'temporu-password-recovery-isolated' },
  });
  const { auth } = client;
  let verified = false;
  return {
    async request(email) {
      const { error } = await auth.resetPasswordForEmail(email, { redirectTo });
      // Do not expose whether the address exists.
      if (error && (error.status >= 500 || error.status === 429)) throw new Error('No pudimos enviar la solicitud. Intenta más tarde.');
    },
    async verify(info) {
      const result = info.kind === 'otp'
        ? await auth.verifyOtp({ token_hash:info.tokenHash, type:'recovery' })
        : info.kind === 'session'
          ? await auth.setSession({access_token:info.access_token, refresh_token:info.refresh_token})
          : null;
      if (!result || result.error || !result.data?.session) throw new Error('El enlace no es válido o expiró.');
      verified = true;
    },
    async update(password) {
      if (!verified) throw new Error('Primero verifica el enlace de recuperación.');
      const { error } = await auth.updateUser({ password });
      if (error) throw new Error('No se pudo cambiar la contraseña. Revisa los requisitos o solicita otro enlace.');
    },
    async completeAlta() {
      if (!verified) return;
      try {
        await client.functions.invoke('alta-cliente', { body: { action: 'complete' } });
      } catch (_) { /* a recovered owner account may not be in an alta */ }
    },
    async finish() {
      verified = false;
      // Local scope does not revoke any other browser's login; the recovery client has no stored session.
      try { await auth.signOut({scope:'local'}); } catch (_) { /* no session persisted */ }
    },
  };
}
