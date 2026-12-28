/**
 * Manda la confirmación de una cita por Brevo. El envío está apagado.
 * No llama a Brevo salvo que CITA_EMAIL_ENABLED sea exactamente "true"
 * y existan BREVO_API_KEY y BREVO_SENDER_EMAIL de un remitente verificado.
 * No lee ni cambia RESUMEN_EMAIL_ENABLED. No manda el resumen del alta.
 * No desplegar y no crear la cuenta de Brevo desde aquí.
 *
 * La página pública usa la llave publishable, que no es un JWT de usuario,
 * así que verify_jwt queda en false. El código de la cita es el secreto.
 * El destinatario sale de la cita guardada: un correo en el cuerpo se ignora.
 *
 * Cuando exista la cuenta y un remitente verificado, en los secretos
 * de la función, no en el repo:
 *   CITA_EMAIL_ENABLED=true
 *   BREVO_API_KEY
 *   BREVO_SENDER_EMAIL
 *   BREVO_SENDER_NAME   opcional, si no está se usa Temporu
 */
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { renderCitaEmail } from '../_shared/cita-correo.mjs';
import { citaSendPlan, deliverCitaEmail } from '../_shared/cita-envio.mjs';
import { corsOk, json } from '../_shared/http.js';

import { requestRuntime, deliveryAllowed, combinedQaAllowlist } from '../_shared/temporu-runtime.mjs';

const CODE = /^(?:[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOk();
  if (req.method !== 'POST') return json({ ok: false, sent: false, reason: 'method' }, 405);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch (_err) {
    return json({ ok: false, sent: false, reason: 'bad_request' }, 400);
  }
  delete body.email;
  delete body.to;

  let code = String(body.code || '').trim().toUpperCase();
  const byId = !code && /^[0-9a-f-]{36}$/i.test(String(body.appointment||'')) && /^[0-9a-f-]{36}$/i.test(String(body.business||''));
  if (!CODE.test(code) && !byId) return json({ ok: true, sent: false, reason: 'not_found' });

  const url = Deno.env.get('SUPABASE_URL') || '';
  const runtime = requestRuntime(url, req.headers.get('origin'), Deno.env.get('PRO_QA_ORIGIN'));
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!runtime || !serviceKey) return json({ ok: true, sent: false, reason: 'not_configured' });

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  if (byId) {
    const authorization = req.headers.get('authorization') || '';
    const anon = Deno.env.get('SUPABASE_ANON_KEY') || '';
    if (!anon || !authorization.startsWith('Bearer ')) return json({ok:false,sent:false,reason:'forbidden'},403);
    const userClient = createClient(url, anon, {global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
    const user = await userClient.auth.getUser();
    if (user.error || !user.data.user) return json({ok:false,sent:false,reason:'forbidden'},403);
    const check = await userClient.rpc('appointment_mail_access',{p_bid:body.business,p_appt:body.appointment});
    if (check.error || check.data !== true) return json({ok:false,sent:false,reason:'forbidden'},403);
    const target = await admin.from('appointments').select('code').eq('id',body.appointment).eq('business_id',body.business).maybeSingle();
    if (target.error || !target.data) return json({ok:false,sent:false,reason:'not_found'});
    code = target.data.code;
  }
  const loaded = await loadCita(admin, code);
  if (loaded.missing) return json({ ok: true, sent: false, reason: 'not_found' });
  if (loaded.error) return json({ ok: true, sent: false, reason: 'not_configured' });

  if (Deno.env.get('CITA_EMAIL_ENABLED') !== 'true' || !Deno.env.get('BREVO_API_KEY') || !Deno.env.get('BREVO_SENDER_EMAIL')) return json({ok:true,sent:false,reason:'not_configured'});
  if (!deliveryAllowed(runtime, Deno.env.get('CITA_EMAIL_ENABLED'), loaded.row.email, combinedQaAllowlist(combinedQaAllowlist(Deno.env.get('QA_EMAIL_ALLOWLIST'), Deno.env.get('QA_EMAIL_ALLOWLIST_EXTRA')), Deno.env.get('QA_BOOKING_EMAIL_ALLOWLIST')))) return json({ok:true,sent:false,reason:'qa_delivery_disabled'});
  const env = {
    CITA_EMAIL_ENABLED: deliveryAllowed(runtime, Deno.env.get('CITA_EMAIL_ENABLED'), loaded.row.email, combinedQaAllowlist(combinedQaAllowlist(Deno.env.get('QA_EMAIL_ALLOWLIST'), Deno.env.get('QA_EMAIL_ALLOWLIST_EXTRA')), Deno.env.get('QA_BOOKING_EMAIL_ALLOWLIST'))) ? 'true' : 'false',
    BREVO_API_KEY: Deno.env.get('BREVO_API_KEY') || '',
    BREVO_SENDER_EMAIL: Deno.env.get('BREVO_SENDER_EMAIL') || '',
    BREVO_SENDER_NAME: Deno.env.get('BREVO_SENDER_NAME') || '',
  };
  const plan = citaSendPlan(loaded.row, env);
  if (plan.action !== 'send') {
    return json({ ok: true, sent: plan.sent, reason: plan.reason });
  }

  let mail;
  try {
    mail = renderCitaEmail(loaded.payload, { publicOrigin: runtime.origin, assetBase: 'https://temporu.com/app/assets/brand' });
  } catch (_err) {
    return json({ ok: true, sent: false, reason: 'not_configured' });
  }

  const claimed = await claimSend(admin, loaded.row.id);
  if (claimed === 'error') return json({ ok: true, sent: false, reason: 'not_configured' });
  if (claimed !== 'ok') return json({ ok: true, sent: true, reason: 'already_sent' });

  let delivery = { sent: false, reason: 'provider_error' };
  try {
    delivery = await deliverCitaEmail(mail, loaded.row.email, env);
  } catch (_err) {
    delivery = { sent: false, reason: 'provider_error' };
  }
  if (!delivery.sent) {
    await admin.from('appointments').update({ confirmation_email_sent_at: null }).eq('id', loaded.row.id);
    return json({ ok: true, sent: false, reason: delivery.reason || 'provider_error' });
  }
  return json({ ok: true, sent: true, reason: '' });
});

function minToHhmm(mins) {
  const value = Number(mins) || 0;
  const hh = Math.floor(value / 60);
  const mm = value % 60;
  return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

async function loadCita(admin, code) {
  const apptRes = await admin
    .from('appointments')
    .select('id, code, reference_code, client_name, client_email, whatsapp, staff_name, service_name, date, start_min, end_min, duration_min, price_mxn, status, confirmation_email_sent_at, business_id')
    .eq('code', code)
    .maybeSingle();
  if (apptRes.error) return { error: true };
  if (!apptRes.data) return { missing: true };

  const appt = apptRes.data;
  const businessRes = await admin
    .from('businesses')
    .select('name, slug, giro_id, address, whatsapp, cancel_hours')
    .eq('id', appt.business_id)
    .maybeSingle();
  if (businessRes.error || !businessRes.data) return { error: true };
  const business = businessRes.data;

  return {
    row: {
      id: appt.id,
      email: appt.client_email || '',
      status: appt.status,
      sentAt: appt.confirmation_email_sent_at,
    },
    payload: {
      giroId: business.giro_id,
      businessName: business.name,
      address: business.address || '',
      cancelHours: business.cancel_hours,
      businessWhatsapp: business.whatsapp || '',
      clientName: appt.client_name,
      email: appt.client_email || '',
      whatsapp: appt.whatsapp || '',
      serviceName: appt.service_name,
      staffName: appt.staff_name || '',
      date: appt.date,
      start: minToHhmm(appt.start_min),
      end: minToHhmm(appt.end_min),
      durationMin: appt.duration_min,
      price: appt.price_mxn,
      code: appt.code,
      referenceCode: appt.reference_code,
    },
  };
}

async function claimSend(admin, id) {
  const { data, error } = await admin
    .from('appointments')
    .update({ confirmation_email_sent_at: new Date().toISOString() })
    .eq('id', id)
    .is('confirmation_email_sent_at', null)
    .select('id');
  if (error) return 'error';
  if (!data || !data.length) return 'taken';
  return 'ok';
}
