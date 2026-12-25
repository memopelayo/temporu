/**
 * Crea la cuenta del cliente sin tocar la sesión master del navegador.
 * Manda el correo de confirmación que ya tiene el proyecto: el enlace, no un código.
 * La espera consulta email_confirmed_at con la llave del servidor. Esa llave no sale.
 * La contraseña se usa una vez para Auth y no se guarda en tablas ni en la respuesta.
 * No desplegar hasta aplicar la migración.
 */
import { corsOk, json } from '../_shared/http.js';
import { authMessage, emailOk, normalizeEmail, passwordOk, requireMaster } from '../_shared/master.js';

import { temporuRuntime, signupResendArgs } from '../_shared/temporu-runtime.mjs';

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
  const password = action === 'start' && typeof body.password === 'string' ? body.password : '';
  delete body.password;
  delete body.pass;

  if (!temporuRuntime(Deno.env.get('SUPABASE_URL'))) return json({ ok: false, message: 'Falta la configuración del servidor.' }, 503);
  const gate = await requireMaster(req);
  if (gate.error) return gate.error;
  const { user, admin, anon } = gate;

  if (!emailOk(email)) return json({ ok: false, message: 'Escribe un correo válido.' }, 400);

  if (action === 'start') return start(admin, anon, user.id, email, password);
  if (action === 'resend') return resend(admin, anon, user.id, email);
  if (action === 'status') return status(admin, user.id, email);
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
  const authConfirmed = row ? await emailConfirmedAt(admin, row.user_id) : null;
  if (row && authConfirmed) {
    await markConfirmed(admin, row.user_id, masterId, authConfirmed);
    return json({ ok: true, confirmed: true, passwordChanged: false, userId: row.user_id, email });
  }
  if (row) {
    const updated = await admin.auth.admin.updateUserById(row.user_id, { password });
    if (updated.error) return json({ ok: false, message: authMessage(updated.error) }, 400);
    return sendLink(anon, email, row.user_id);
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
  return sendLink(anon, email, userId);
}

async function resend(admin, anon, masterId, email) {
  const found = await pendingRow(admin, email);
  if (found.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  const row = found.row;
  if (!row || row.master_id !== masterId) {
    return json({ ok: false, message: 'Ese correo no está en este alta.' }, 404);
  }
  const authConfirmed = row.confirmed_at || await emailConfirmedAt(admin, row.user_id);
  if (authConfirmed) {
    if (!row.confirmed_at) await markConfirmed(admin, row.user_id, masterId, authConfirmed);
    return json({ ok: true, confirmed: true, passwordChanged: false, userId: row.user_id, email });
  }
  return sendLink(anon, email, row.user_id);
}

async function sendLink(anon, email, userId) {
  // Usa la plantilla actual del proyecto. En el plan Free es el enlace, no un código.
  const sent = await anon.auth.resend(signupResendArgs(temporuRuntime(Deno.env.get('SUPABASE_URL')), email));
  if (sent.error) return json({ ok: false, message: authMessage(sent.error) }, 400);
  return json({ ok: true, pending: true, userId, email });
}

async function status(admin, masterId, email) {
  const found = await pendingRow(admin, email);
  if (found.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  const row = found.row;
  if (!row || row.master_id !== masterId) {
    return json({ ok: false, message: 'Ese correo no está en este alta.' }, 404);
  }
  if (row.confirmed_at) {
    return json({ ok: true, confirmed: true, userId: row.user_id, email });
  }
  const confirmedAt = await emailConfirmedAt(admin, row.user_id);
  if (!confirmedAt) return json({ ok: true, confirmed: false, userId: row.user_id, email });
  const marked = await markConfirmed(admin, row.user_id, masterId, confirmedAt);
  if (marked.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  return json({ ok: true, confirmed: true, userId: row.user_id, email });
}

async function emailConfirmedAt(admin, userId) {
  const existing = await admin.auth.admin.getUserById(userId);
  const user = existing.data && existing.data.user;
  return (user && user.email_confirmed_at) || null;
}

function markConfirmed(admin, userId, masterId, confirmedAt) {
  return admin
    .from('alta_clientes')
    .update({ confirmed_at: confirmedAt })
    .eq('user_id', userId)
    .eq('master_id', masterId);
}
