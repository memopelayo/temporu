// Isolated Supabase Auth client for the client's own phone.
// Never use or replace the master or owner session.
const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
const ORIGINS = Object.freeze({
  'https://rtvtfhdwfemyjfqjpnrm.supabase.co': 'https://temporu-booking-router-test.memopelayo.workers.dev',
  'https://akykvhposjgtfuferewp.supabase.co': 'https://temporu.com',
});
const SETUP_TYPES = new Set(['signup', 'invite', 'recovery', 'email']);

export function setupRedirect(config, origin) {
  if (ORIGINS[config?.url] !== origin || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config?.anonKey || '')) {
    throw new Error('Entorno no disponible.');
  }
  return origin + '/alta/confirmacion.html';
}

export function parseSetup(hash) {
  const raw = String(hash || '');
  const p = new URLSearchParams(raw.replace(/^#/, ''));
  if (!raw) return { kind: 'idle' };
  if (p.get('error') || p.get('error_code')) return { kind: 'invalid' };
  const type = p.get('type');
  if (!SETUP_TYPES.has(type)) return { kind: 'invalid' };
  const tokenHash = p.get('token_hash');
  if (tokenHash && /^[A-Za-z0-9_-]{20,256}$/.test(tokenHash)) return { kind: 'otp', type, tokenHash };
  if (p.get('access_token') && p.get('refresh_token')) {
    return { kind: 'session', type, access_token: p.get('access_token'), refresh_token: p.get('refresh_token') };
  }
  return { kind: 'invalid' };
}

export async function createInitialPassword(config, origin, factory) {
  setupRedirect(config, origin);
  const create = factory || (await import(SDK)).createClient;
  const client = create(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: 'implicit',
      storageKey: 'temporu-initial-password-isolated',
    },
  });
  const { auth } = client;
  let verified = false;
  return {
    client,
    async verify(info) {
      const otpType = info.type === 'invite' ? 'invite' : info.type === 'recovery' ? 'recovery' : info.type === 'email' ? 'email' : 'signup';
      const result = info.kind === 'otp'
        ? await auth.verifyOtp({ token_hash: info.tokenHash, type: otpType })
        : info.kind === 'session'
          ? await auth.setSession({ access_token: info.access_token, refresh_token: info.refresh_token })
          : null;
      if (!result || result.error || !result.data?.session) throw new Error('El enlace no es válido o expiró.');
      verified = true;
    },
    async update(password) {
      if (!verified) throw new Error('Primero abre el enlace de tu correo.');
      const { error } = await auth.updateUser({ password });
      if (error) throw new Error('No se pudo guardar la contraseña. Revisa los requisitos o pide otro enlace.');
    },
    async complete() {
      if (!verified) throw new Error('Primero abre el enlace de tu correo.');
      const { data, error } = await client.functions.invoke('alta-cliente', { body: { action: 'complete' } });
      if (error || !data || data.ok === false) throw new Error('No se pudo terminar. Intenta de nuevo.');
      verified = false;
      try { await auth.signOut({ scope: 'local' }); } catch (_) { /* isolated session is not persisted */ }
    },
  };
}
