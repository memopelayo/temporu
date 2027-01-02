// Isolated Supabase Auth client: never use/replace the master or owner session.
import { boundAuthOrigin } from './auth-origin.js?v=20270101prod';

const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
export function recoveryRedirect(config, origin) {
  return boundAuthOrigin(config, origin) + '/alta/recuperar.html';
}
export function parseRecovery(hash) {
  const raw = String(hash || '');
  const p = new URLSearchParams(raw.replace(/^[#?]/, ''));
  if (p.get('error') || p.get('error_code')) return { kind: 'invalid' };
  if (p.get('type') !== 'recovery') return { kind: raw ? 'invalid' : 'request' };
  const tokenHash = p.get('token_hash');
  if (tokenHash && /^[A-Za-z0-9_-]{20,256}$/.test(tokenHash)) return { kind: 'otp', tokenHash };
  if (p.get('access_token') && p.get('refresh_token')) return { kind: 'session', access_token:p.get('access_token'), refresh_token:p.get('refresh_token') };
  return { kind: 'invalid' };
}
// The only additional URL parameter is a public visual division, never a role.
export function recoveryPageLocation(hash, search) {
  const query = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  const brand = query.get('brand') === 'salud' ? 'salud' : query.get('brand') === 'negocios' ? 'negocios' : null;
  query.delete('brand');
  const remaining = query.toString();
  return { brand, info:parseRecovery(hash || (remaining ? '?' + remaining : '')) };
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
    // Cosmetic only: these calls do not authorize access or change the isolated session.
    async recognizeAppearance(token,email) {
      if (config.passkeysEnabled !== true || !/^[0-9a-f]{64}$/.test(token) || !email) return false;
      try { const {data,error}=await client.rpc('temporary_master_appearance_check',{p_token:token,p_email:email}); return !error && data===true; } catch { return false; }
    },
    async verifiedMaster() {
      if (!verified) return false;
      try { const {data,error}=await client.rpc('is_platform_master'); return !error && data===true; } catch { return false; }
    },
    async update(password) {
      if (!verified) throw new Error('Primero verifica el enlace de recuperación.');
      const { error } = await auth.updateUser({ password });
      if (error) throw new Error('No se pudo cambiar la contraseña. Revisa los requisitos o solicita otro enlace.');
    },
    async completeAlta() {
      if (!verified) return;
      try {
        const result=await client.functions.invoke('alta-cliente', { body: { action: 'complete' } });
        return {activated:!result.error && result.data?.passwordSet===true};
      } catch (_) { /* a recovered owner account may not be in an alta */ }
      return {activated:false};
    },
    async finish() {
      verified = false;
      // Local scope does not revoke any other browser's login; the recovery client has no stored session.
      try { await auth.signOut({scope:'local'}); } catch (_) { /* no session persisted */ }
    },
  };
}
