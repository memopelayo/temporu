/**
 * Crea la cuenta del cliente sin tocar la sesión master del navegador.
 * La contraseña se usa una vez para Auth y no se guarda en tablas ni en la respuesta.
 * No desplegar hasta aplicar la migración y pegar la plantilla del código.
 */
import { corsOk, json } from '../_shared/http.js';
import { authMessage, emailOk, normalizeEmail, passwordOk, requireMaster } from '../_shared/master.js';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOk();
  if (req.method !== 'POST') return json({ ok: false, message: 'No se pudo completar.' }, 405);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch (_err) {
    return json({ ok: false, message: 'No se pudo completar.' }, 400);
  }

  const action = String(body.action || '');
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  const code = String(body.code || '').replace(/\D/g, '').slice(0, 6);

  const gate = await requireMaster(req);
  if (gate.error) return gate.error;
  const { user, admin, anon } = gate;

  if (!emailOk(email)) return json({ ok: false, message: 'Escribe un correo válido.' }, 400);

  if (action === 'start') return start(admin, anon, user.id, email, password);
  if (action === 'resend') return resend(admin, anon, user.id, email);
  if (action === 'confirm') return confirm(admin, anon, user.id, email, code);
  return json({ ok: false, message: 'No se pudo completar.' }, 400);
});

async function pendingRow(admin, email) {
  const { data, error } = await admin
    .from('alta_clientes')
    .select('user_id, email, master_id, confirmed_at')
    .eq('email', email)
    .maybeSingle();
  if (error) return { error };
  return { row: data };
}

async function start(admin, anon, masterId, email, password) {
  if (!passwordOk(password)) {
    return json({ ok: false, message: 'La contraseña debe tener al menos 8 caracteres y una mayúscula.' }, 400);
  }
  const found = await pendingRow(admin, email);
  if (found.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  const row = found.row;

  if (row && row.master_id !== masterId) {
    return json({ ok: false, message: 'Ese correo ya está en otro alta.' }, 409);
  }
  if (row && row.confirmed_at) {
    return json({
      ok: true,
      confirmed: true,
      passwordChanged: false,
      userId: row.user_id,
      email,
    });
  }
  if (row) {
    const updated = await admin.auth.admin.updateUserById(row.user_id, { password });
    if (updated.error) return json({ ok: false, message: authMessage(updated.error) }, 400);
    return sendCode(anon, email, row.user_id);
  }

  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: false,
  });
  if (created.error || !created.data.user) {
    return json({ ok: false, message: authMessage(created.error) }, 400);
  }
  const userId = created.data.user.id;
  const inserted = await admin.from('alta_clientes').insert({
    user_id: userId,
    email,
    master_id: masterId,
  });
  if (inserted.error) {
    await admin.auth.admin.deleteUser(userId);
    return json({ ok: false, message: 'No se pudo completar.' }, 500);
  }
  return sendCode(anon, email, userId);
}

async function resend(admin, anon, masterId, email) {
  const found = await pendingRow(admin, email);
  if (found.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  const row = found.row;
  if (!row || row.master_id !== masterId) {
    return json({ ok: false, message: 'Ese correo no está en este alta.' }, 404);
  }
  if (row.confirmed_at) {
    return json({
      ok: true,
      confirmed: true,
      passwordChanged: false,
      userId: row.user_id,
      email,
    });
  }
  return sendCode(anon, email, row.user_id);
}

async function sendCode(anon, email, userId) {
  const sent = await anon.auth.resend({ type: 'signup', email });
  if (sent.error) return json({ ok: false, message: authMessage(sent.error) }, 400);
  return json({ ok: true, pending: true, userId, email });
}

async function confirm(admin, anon, masterId, email, code) {
  if (!/^[0-9]{6}$/.test(code)) {
    return json({ ok: false, message: 'Escribe el código de 6 números.' }, 400);
  }
  const found = await pendingRow(admin, email);
  if (found.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  const row = found.row;
  if (!row || row.master_id !== masterId) {
    return json({ ok: false, message: 'Ese correo no está en este alta.' }, 404);
  }
  if (row.confirmed_at) {
    return json({ ok: true, confirmed: true, userId: row.user_id, email });
  }

  const verified = await anon.auth.verifyOtp({ email, token: code, type: 'signup' });
  if (verified.error || !verified.data || !verified.data.user) {
    const existing = await admin.auth.admin.getUserById(row.user_id);
    const already = existing.data && existing.data.user && existing.data.user.email_confirmed_at;
    if (!already) return json({ ok: false, message: authMessage(verified.error) }, 400);
  } else {
    const access = verified.data.session && verified.data.session.access_token;
    if (access) {
      try {
        await admin.auth.admin.signOut(access, 'global');
      } catch (_err) { /* el navegador no recibe esta sesión */ }
    }
  }
  const marked = await admin
    .from('alta_clientes')
    .update({ confirmed_at: new Date().toISOString() })
    .eq('user_id', row.user_id)
    .eq('master_id', masterId);
  if (marked.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  return json({ ok: true, confirmed: true, userId: row.user_id, email });
}
