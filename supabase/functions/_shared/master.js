/** Comprueba la sesión master. La llave service_role no sale de aquí. */
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { json } from './http.js';

export function serverConfig() {
  return {
    url: Deno.env.get('SUPABASE_URL') || '',
    anonKey: Deno.env.get('SUPABASE_ANON_KEY') || '',
    serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
  };
}

export async function requireUser(req) {
  const cfg = serverConfig();
  if (!cfg.url || !cfg.anonKey || !cfg.serviceKey) {
    return { error: json({ ok: false, message: 'Falta la configuración del servidor.' }, 500) };
  }
  const authHeader = req.headers.get('Authorization') || '';
  if (!/^bearer\s+\S+/i.test(authHeader)) {
    return { error: json({ ok: false, message: 'Entra de nuevo para continuar.' }, 401) };
  }
  const userClient = createClient(cfg.url, cfg.anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const userRes = await userClient.auth.getUser();
  if (userRes.error || !userRes.data.user) {
    return { error: json({ ok: false, message: 'Entra de nuevo para continuar.' }, 401) };
  }
  const admin = createClient(cfg.url, cfg.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { user: userRes.data.user, admin, userClient };
}

export async function requireMaster(req) {
  const cfg = serverConfig();
  if (!cfg.url || !cfg.anonKey || !cfg.serviceKey) {
    return { error: json({ ok: false, message: 'Falta la configuración del servidor.' }, 500) };
  }
  const authHeader = req.headers.get('Authorization') || '';
  if (!/^bearer\s+\S+/i.test(authHeader)) {
    return { error: json({ ok: false, message: 'Entra de nuevo como master.' }, 401) };
  }
  const userClient = createClient(cfg.url, cfg.anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const userRes = await userClient.auth.getUser();
  if (userRes.error || !userRes.data.user) {
    return { error: json({ ok: false, message: 'Entra de nuevo como master.' }, 401) };
  }
  const masterRes = await userClient.rpc('is_platform_master');
  if (masterRes.error) {
    const missing = /could not find the function|PGRST202/i.test(masterRes.error.message || '');
    return {
      error: json({
        ok: false,
        message: missing
          ? 'Falta activar la lista de masters en la base.'
          : 'No se pudo comprobar la cuenta master.',
      }, missing ? 503 : 500),
    };
  }
  if (!masterRes.data) {
    return { error: json({ ok: false, message: 'Esta cuenta no puede dar de alta un negocio.' }, 403) };
  }
  const admin = createClient(cfg.url, cfg.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const anon = createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { user: userRes.data.user, admin, anon };
}

export function authMessage(error) {
  const raw = String((error && error.message) || '');
  if (/already registered|already been registered|already exists/i.test(raw)) return 'Ese correo ya tiene cuenta.';
  if (/rate limit/i.test(raw)) return 'Se enviaron demasiados correos. Espera un momento e intenta de nuevo.';
  if (/password/i.test(raw)) return 'La contraseña no cumple lo que pide el proyecto.';
  if (/expired/i.test(raw)) return 'Ese código ya venció. Pide otro.';
  if (/invalid|otp|token/i.test(raw)) return 'Ese código no coincide. Revisa el correo e intenta de nuevo.';
  return 'No se pudo completar.';
}

export function otpAuthMessage(error) {
  const raw = String((error && error.message) || '');
  if (/rate limit/i.test(raw)) return 'Se intentó demasiadas veces. Espera un momento e intenta de nuevo.';
  if (/expired/i.test(raw)) return 'Ese código ya venció. Pide otro.';
  if (/invalid|otp|token/i.test(raw)) return 'Ese código no coincide. Revisa los 6 dígitos e intenta de nuevo.';
  return 'No se pudo confirmar el código. Intenta de nuevo.';
}

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function emailOk(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 320;
}

export function passwordOk(password) {
  const value = String(password || '');
  return value.length >= 8 && value.length <= 72 && /\p{Lu}/u.test(value);
}
