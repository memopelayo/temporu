/**
 * Crea la cuenta del cliente sin tocar la sesión master del navegador.
 * El master solo envía el correo. El servidor pone una contraseña aleatoria
 * que nadie ve. El cliente dicta el código de 6 dígitos; el master lo escribe
 * en /alta/. verifyOtp usa un cliente Auth aislado. El cliente crea su
 * contraseña en su teléfono. No se guarda ni se responde ninguna contraseña.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { corsOk, json } from '../_shared/http.js';
import { authMessage, emailOk, normalizeEmail, otpAuthMessage, requireMaster, requireUser, serverConfig } from '../_shared/master.js';
import {
  altaAccountReady,
  clearedAppMetadata,
  passwordPending,
  pendingAppMetadata,
  randomSignupPassword,
  startDecision,
} from '../_shared/alta-password.mjs';
import { isolatedClientOptions, otpOk, verifySignupOtp } from '../_shared/alta-otp.mjs';
import { sendDirectQaOtp, usesDirectQaOtp } from '../_shared/qa-direct-otp.mjs';
import { requestRuntime, signupResendArgs, recoveryRedirectTo, authMailRecipientAllowed, combinedQaAllowlist } from '../_shared/temporu-runtime.mjs';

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
  const token = String(body.token || body.code || '');
  delete body.password;
  delete body.pass;
  delete body.token;
  delete body.code;

  const runtime = requestRuntime(Deno.env.get('SUPABASE_URL'), req.headers.get('origin'), Deno.env.get('PRO_QA_ORIGIN'));
  if (!runtime) return json({ ok: false, message: 'Falta la configuración del servidor.' }, 503);

  if (action === 'complete') return completeOwnPassword(req);

  const gate = await requireMaster(req);
  if (gate.error) return gate.error;
  const { user, admin, anon } = gate;

  if (!emailOk(email)) return json({ ok: false, message: 'Escribe un correo válido.' }, 400);

  // Start, resend and verify may all send Auth mail; reject before account creation or OTP verification in QA.
  if (['start','resend','verify'].includes(action) && !authMailRecipientAllowed(runtime, email, combinedQaAllowlist(Deno.env.get('QA_EMAIL_ALLOWLIST'), Deno.env.get('QA_EMAIL_ALLOWLIST_EXTRA')))) {
    return json({ ok: false, message: 'Este correo no está autorizado para pruebas.' }, 403);
  }

  if (action === 'start') return start(admin, anon, user.id, email, runtime);
  if (action === 'resend') return resend(admin, anon, user.id, email, runtime);
  if (action === 'status') return status(admin, user.id, email);
  if (action === 'verify') return verify(admin, user.id, email, token, runtime);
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

async function pendingRowByUser(admin, userId) {
  const { data, error } = await admin
    .from('alta_clientes')
    .select('user_id, email, master_id, confirmed_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return { error };
  return { row: data };
}

async function loadAuthUser(admin, userId) {
  const existing = await admin.auth.admin.getUserById(userId);
  return (existing.data && existing.data.user) || null;
}

async function start(admin, anon, masterId, email, runtime) {
  const found = await pendingRow(admin, email);
  if (found.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  const row = found.row;
  const authUser = row ? await loadAuthUser(admin, row.user_id) : null;
  const decision = startDecision(row, authUser, masterId);

  if (decision.action === 'conflict') {
    return json({ ok: false, message: 'Ese correo ya está en otro alta.' }, 409);
  }
  if (decision.action === 'already_ready') {
    if (row && !row.confirmed_at && authUser && authUser.email_confirmed_at) {
      await markConfirmed(admin, row.user_id, masterId, authUser.email_confirmed_at);
    }
    return json({
      ok: true,
      confirmed: true,
      passwordChanged: false,
      userId: row.user_id,
      email,
    });
  }
  if (decision.action === 'need_password') {
    const sent = await sendSetupLink(anon, email, row.user_id, runtime);
    if (sent.status !== 200) return sent;
    return confirmedReady(row.user_id, email, true);
  }
  if (decision.action === 'resend_confirm') {
    return sendLink(admin, anon, masterId, email, row.user_id, runtime);
  }

  const created = await admin.auth.admin.createUser({
    email,
    password: randomSignupPassword(),
    email_confirm: false,
    app_metadata: pendingAppMetadata(),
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
  return sendLink(admin, anon, masterId, email, userId, runtime);
}

async function resend(admin, anon, masterId, email, runtime) {
  const found = await pendingRow(admin, email);
  if (found.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  const row = found.row;
  if (!row || row.master_id !== masterId) {
    return json({ ok: false, message: 'Ese correo no está en este alta.' }, 404);
  }
  const authUser = await loadAuthUser(admin, row.user_id);
  if (altaAccountReady(authUser, row)) {
    if (!row.confirmed_at && authUser && authUser.email_confirmed_at) {
      await markConfirmed(admin, row.user_id, masterId, authUser.email_confirmed_at);
    }
    return json({ ok: true, confirmed: true, passwordChanged: false, userId: row.user_id, email });
  }
  if (authUser && authUser.email_confirmed_at && passwordPending(authUser)) {
    const sent = await sendSetupLink(anon, email, row.user_id, runtime);
    if (sent.status !== 200) return sent;
    return confirmedReady(row.user_id, email, true);
  }
  return sendLink(admin, anon, masterId, email, row.user_id, runtime);
}

async function sendLink(admin, anon, masterId, email, userId, runtime) {
  if (usesDirectQaOtp(runtime)) {
    const result = await sendDirectQaOtp({admin, runtime, email, userId, masterId, env:{
      apiKey: Deno.env.get('BREVO_API_KEY') || '',
      senderEmail: Deno.env.get('BREVO_SENDER_EMAIL') || '',
      senderName: Deno.env.get('BREVO_SENDER_NAME') || 'Temporu',
    }});
    if (!result.ok) {
      if (result.reason === 'rate_limit') return json({ok:false,message:'Espera dos minutos antes de pedir otro código.'},429);
      return json({ok:false,message:'No pudimos enviar el código. Intenta más tarde.'},502);
    }
    return json({ok:true,pending:true,userId,email});
  }
  const sent = await anon.auth.resend(signupResendArgs(runtime, email));
  if (sent.error) return json({ ok: false, message: authMessage(sent.error) }, 400);
  return json({ ok: true, pending: true, userId, email });
}

async function sendSetupLink(anon, email, userId, runtime) {
  const sent = await anon.auth.resetPasswordForEmail(email, { redirectTo: recoveryRedirectTo(runtime) });
  if (sent.error) return json({ ok: false, message: authMessage(sent.error) }, 400);
  return json({ ok: true, pending: true, passwordPending: true, userId, email });
}

async function status(admin, masterId, email) {
  const found = await pendingRow(admin, email);
  if (found.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  const row = found.row;
  if (!row || row.master_id !== masterId) {
    return json({ ok: false, message: 'Ese correo no está en este alta.' }, 404);
  }
  const authUser = await loadAuthUser(admin, row.user_id);
  if (!authUser || !authUser.email_confirmed_at) {
    return json({ ok: true, confirmed: false, userId: row.user_id, email });
  }
  if (!row.confirmed_at) {
    const marked = await markConfirmed(admin, row.user_id, masterId, authUser.email_confirmed_at);
    if (marked.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  }
  return confirmedReady(row.user_id, email, passwordPending(authUser));
}

async function verify(admin, masterId, email, token, runtime) {
  if (!otpOk(token)) return json({ ok: false, message: 'Escribe los 6 dígitos del correo.' }, 400);
  const found = await pendingRow(admin, email);
  if (found.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  const row = found.row;
  if (!row || row.master_id !== masterId) {
    return json({ ok: false, message: 'Ese correo no está en este alta.' }, 404);
  }
  const authUser = await loadAuthUser(admin, row.user_id);
  if (authUser && authUser.email_confirmed_at) {
    if (!row.confirmed_at) {
      const marked = await markConfirmed(admin, row.user_id, masterId, authUser.email_confirmed_at);
      if (marked.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
    }
    if (passwordPending(authUser)) {
      const cfg = serverConfig();
      const anon = createClient(cfg.url, cfg.anonKey, isolatedClientOptions());
      const setup = await sendSetupLink(anon, email, row.user_id, runtime);
      if (setup.status !== 200) return passwordDeliveryFailed();
    }
    return confirmedReady(row.user_id, email, passwordPending(authUser));
  }

  const cfg = serverConfig();
  if (!cfg.url || !cfg.anonKey) return json({ ok: false, message: 'Falta la configuración del servidor.' }, 500);
  const isolated = createClient(cfg.url, cfg.anonKey, isolatedClientOptions());
  const checked = await verifySignupOtp(isolated.auth, email, token, usesDirectQaOtp(runtime) ? 'email' : 'signup');
  if (!checked.ok) {
    if (checked.invalid) return json({ ok: false, message: checked.message }, 400);
    return json({ ok: false, message: otpAuthMessage(checked.error) }, 400);
  }
  if (!checked.user || checked.user.id !== row.user_id) {
    return json({ ok: false, message: 'Ese código no coincide. Revisa los 6 dígitos e intenta de nuevo.' }, 400);
  }

  const confirmedUser = await loadAuthUser(admin, row.user_id);
  if (!confirmedUser || !confirmedUser.email_confirmed_at) {
    return json({ ok: false, message: 'No se pudo confirmar el correo. Intenta de nuevo.' }, 500);
  }
  const marked = await markConfirmed(admin, row.user_id, masterId, confirmedUser.email_confirmed_at);
  if (marked.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);

  if (passwordPending(confirmedUser)) {
    const setupClient = createClient(cfg.url, cfg.anonKey, isolatedClientOptions());
    const setup = await sendSetupLink(setupClient, email, row.user_id, runtime);
    if (setup.status !== 200) return passwordDeliveryFailed();
  }
  return confirmedReady(row.user_id, email, passwordPending(confirmedUser));
}

function passwordDeliveryFailed() {
  return json({ ok: false, message: 'El correo ya se confirmó, pero no pudimos enviar la liga para crear la contraseña. Pulsa Reenviar código para intentarlo otra vez.' }, 502);
}

function confirmedReady(userId, email, pendingPassword) {
  return json({
    ok: true,
    confirmed: true,
    passwordPending: !!pendingPassword,
    userId,
    email,
  });
}

async function completeOwnPassword(req) {
  const gate = await requireUser(req);
  if (gate.error) return gate.error;
  const found = await pendingRowByUser(gate.admin, gate.user.id);
  if (found.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  const row = found.row;
  if (!row) return json({ ok: false, message: 'No se pudo completar.' }, 404);

  const authUser = await loadAuthUser(gate.admin, gate.user.id);
  if (!authUser || !authUser.email_confirmed_at) {
    return json({ ok: false, message: 'Primero confirma tu correo.' }, 409);
  }
  if (!passwordPending(authUser) && (row.confirmed_at || altaAccountReady(authUser, row))) {
    return json({ ok: true, confirmed: true, userId: row.user_id, email: row.email });
  }
  const updated = await gate.admin.auth.admin.updateUserById(gate.user.id, {
    app_metadata: clearedAppMetadata(authUser.app_metadata),
  });
  if (updated.error) return json({ ok: false, message: 'No se pudo completar.' }, 500);
  return json({ ok: true, passwordSet: true, userId: row.user_id, email: row.email });
}

function markConfirmed(admin, userId, masterId, confirmedAt) {
  return admin
    .from('alta_clientes')
    .update({ confirmed_at: confirmedAt })
    .eq('user_id', userId)
    .eq('master_id', masterId);
}

