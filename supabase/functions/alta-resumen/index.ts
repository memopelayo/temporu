/**
 * Arma el resumen del negocio. El envío está apagado.
 * No llama a Brevo ni a Resend salvo que RESUMEN_EMAIL_ENABLED sea exactamente "true"
 * y existan las llaves de un remitente ya verificado. No incluye la contraseña.
 * No desplegar y no crear la cuenta de Brevo desde aquí.
 *
 * Para Brevo, cuando exista una cuenta y un remitente verificado:
 *   RESUMEN_EMAIL_ENABLED=true
 *   BREVO_API_KEY           llave de la API (SMTP y API, plan free)
 *   BREVO_SENDER_EMAIL      correo verificado en Brevo, o de un dominio verificado
 *   BREVO_SENDER_NAME       opcional, si no está se usa Temporu
 * Brevo rechaza el envío si el remitente o el dominio no están verificados.
 *
 * Resend queda como camino de respaldo, también apagado:
 *   RESEND_API_KEY y RESUMEN_EMAIL_FROM
 * Si Brevo está completo, se usa Brevo y no Resend.
 */
import { renderResumenEmail } from '../_shared/resumen-correo.mjs';
import { corsOk, json } from '../_shared/http.js';
import { requireMaster } from '../_shared/master.js';

import { requestRuntime, bookingUrl, deliveryAllowed, combinedQaAllowlist } from '../_shared/temporu-runtime.mjs';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOk();
  if (req.method !== 'POST') return json({ ok: false, message: 'No se pudo completar.' }, 405);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch (_err) {
    return json({ ok: false, message: 'No se pudo completar.' }, 400);
  }
  delete body.password;
  delete body.pass;

  const runtime = requestRuntime(Deno.env.get('SUPABASE_URL'), req.headers.get('origin'), Deno.env.get('PRO_QA_ORIGIN'));
  if (!runtime) return json({ ok: false, sent: false, message: 'Falta la configuración del servidor.' }, 503);
  const gate = await requireMaster(req);
  if (gate.error) return gate.error;

  const businessId = String(body.businessId || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(businessId)) {
    return json({ ok: false, message: 'Falta el negocio.' }, 400);
  }

  const loaded = await loadBusiness(gate.admin, businessId, gate.user.id, runtime);
  if (loaded.error) return loaded.error;

  let mail;
  try {
    mail = renderResumenEmail(loaded.payload, { assetBase: 'https://temporu.com/app/assets/brand' });
  } catch (_err) {
    return json({ ok: false, sent: false, message: 'No se pudo armar el correo.' }, 500);
  }

  let delivery;
  try {
    delivery = await deliverResumen(mail, loaded.payload.email, runtime);
  } catch (_err) {
    delivery = { sent: false, reason: 'provider_error' };
  }
  return json({ ok: true, sent: delivery.sent, reason: delivery.reason || '' });
});

async function deliverResumen(mail, to, runtime) {
  if (!deliveryAllowed(runtime, Deno.env.get('RESUMEN_EMAIL_ENABLED'), to, combinedQaAllowlist(Deno.env.get('QA_EMAIL_ALLOWLIST'), Deno.env.get('QA_EMAIL_ALLOWLIST_EXTRA')))) {
    return { sent: false, reason: 'not_configured' };
  }
  const brevoKey = Deno.env.get('BREVO_API_KEY') || '';
  const brevoFrom = Deno.env.get('BREVO_SENDER_EMAIL') || '';
  if (brevoKey && brevoFrom) return sendBrevo(mail, to, brevoKey, brevoFrom);
  const resendKey = Deno.env.get('RESEND_API_KEY') || '';
  const resendFrom = Deno.env.get('RESUMEN_EMAIL_FROM') || '';
  if (resendKey && resendFrom) return sendResend(mail, to, resendKey, resendFrom);
  return { sent: false, reason: 'not_configured' };
}

async function sendBrevo(mail, to, apiKey, senderEmail) {
  const sent = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sender: {
        email: senderEmail,
        name: Deno.env.get('BREVO_SENDER_NAME') || 'Temporu',
      },
      to: [{ email: to }],
      subject: mail.subject,
      htmlContent: mail.html,
      textContent: mail.text,
    }),
  });
  if (!sent.ok) return { sent: false, reason: 'provider_error' };
  return { sent: true };
}

async function sendResend(mail, to, apiKey, from) {
  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    }),
  });
  if (!sent.ok) return { sent: false, reason: 'provider_error' };
  return { sent: true };
}

async function loadBusiness(admin, businessId, masterId, runtime) {
  const businessRes = await admin
    .from('businesses')
    .select('id, name, slug, giro_id, address, hours, created_by, plan')
    .eq('id', businessId)
    .maybeSingle();
  if (businessRes.error) {
    return { error: json({ ok: false, sent: false, reason: 'error', message: 'No se pudo leer el negocio.' }, 500) };
  }
  if (!businessRes.data) {
    return { error: json({ ok: false, sent: false, reason: 'not_found', message: 'No se pudo leer el negocio.' }, 404) };
  }
  const business = businessRes.data;
  if (business.created_by !== masterId) {
    return { error: json({ ok: false, message: 'Este negocio no lo diste de alta con esta cuenta.' }, 403) };
  }

  const memberRes = await admin
    .from('business_members')
    .select('user_id')
    .eq('business_id', businessId)
    .eq('role', 'owner')
    .maybeSingle();
  if (memberRes.error || !memberRes.data || memberRes.data.user_id === masterId) {
    return { error: json({ ok: false, message: 'El negocio no quedó a nombre del cliente.' }, 409) };
  }

  const owner = await admin.auth.admin.getUserById(memberRes.data.user_id);
  const email = owner.data && owner.data.user && owner.data.user.email;
  if (owner.error || !email) {
    return { error: json({ ok: false, message: 'No se pudo leer la cuenta del cliente.' }, 500) };
  }

  const [staffRes, serviceRes] = await Promise.all([
    admin.from('staff').select('name, active').eq('business_id', businessId).order('created_at'),
    admin.from('services').select('name, duration_min, price_mxn, active').eq('business_id', businessId).order('name'),
  ]);
  if (staffRes.error || serviceRes.error) {
    return { error: json({ ok: false, message: 'No se pudo leer el negocio.' }, 500) };
  }

  const slug = encodeURIComponent(business.slug || '');
  return {
    payload: {
      giroId: business.giro_id,
      planId: business.plan,
      name: business.name,
      email,
      address: business.address || '',
      hours: business.hours,
      staff: (staffRes.data || []).filter((row) => row.active !== false),
      services: (serviceRes.data || []).filter((row) => row.active !== false).map((row) => ({
        name: row.name,
        durationMin: row.duration_min,
        price: row.price_mxn,
      })),
      ownerUrl: runtime.origin + '/app/?n=' + slug,
      bookUrl: bookingUrl(runtime, business.slug, runtime.kind === 'production' || Deno.env.get('BOOKING_CLEAN_URLS_ENABLED') === 'true'),
    },
  };
}
