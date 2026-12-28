/**
 * Envía el correo de invitación de administrador.
 * El dueño o la cuenta master que dio de alta el negocio pueden pedir el envío.
 * El destinatario sale de la invitación guardada.
 *
 * Secretos, no en el repo:
 *   INVITE_EMAIL_ENABLED=true   o, en producción, basta con las llaves de Brevo
 *   BREVO_API_KEY
 *   BREVO_SENDER_EMAIL
 *   BREVO_SENDER_NAME opcional
 */
import { corsOk, json } from '../_shared/http.js';
import { requireUser } from '../_shared/master.js';
import { requestRuntime, deliveryAllowed, combinedQaAllowlist } from '../_shared/temporu-runtime.mjs';
import { renderInviteMail } from '../_shared/invite-correo.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOk();
  if (req.method !== 'POST') return json({ ok: false, sent: false, reason: 'method' }, 405);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch (_err) {
    return json({ ok: false, sent: false, reason: 'bad_request' }, 400);
  }

  const runtime = requestRuntime(Deno.env.get('SUPABASE_URL'), req.headers.get('origin'), Deno.env.get('PRO_QA_ORIGIN'));
  if (!runtime) return json({ ok: false, sent: false, reason: 'not_configured' }, 503);
  const gate = await requireUser(req);
  if (gate.error) return gate.error;

  const businessId = String(body.businessId || '');
  const inviteId = String(body.inviteId || '');
  if (!UUID.test(businessId) || !UUID.test(inviteId)) {
    return json({ ok: false, sent: false, reason: 'bad_request' }, 400);
  }

  const payloadRes = await gate.userClient.rpc('team_invite_mail_payload', { p_bid: businessId, p_id: inviteId });
  if (payloadRes.error || !payloadRes.data) {
    return json({ ok: false, sent: false, reason: 'not_found' }, 404);
  }
  const payload = payloadRes.data as { email: string; name: string; business_name: string };

  const link = runtime.origin + '/app/?team=select';
  const mail = renderInviteMail({
    businessName: payload.business_name,
    adminName: payload.name,
    link,
    assetBase: 'https://temporu.com/app/assets/brand',
  });

  const flag = Deno.env.get('INVITE_EMAIL_ENABLED') || Deno.env.get('RESUMEN_EMAIL_ENABLED') || '';
  const productionReady = runtime.kind === 'production'
    && !!(Deno.env.get('BREVO_API_KEY') || '').trim()
    && !!(Deno.env.get('BREVO_SENDER_EMAIL') || '').trim();
  const enabled = deliveryAllowed(runtime, flag === 'true' || productionReady ? 'true' : flag, payload.email, combinedQaAllowlist(Deno.env.get('QA_EMAIL_ALLOWLIST'), Deno.env.get('QA_EMAIL_ALLOWLIST_EXTRA')))
    || (runtime.kind === 'production' && productionReady);
  if (!enabled) return json({ ok: true, sent: false, reason: 'not_configured', link });

  const brevoKey = (Deno.env.get('BREVO_API_KEY') || '').trim();
  const brevoFrom = (Deno.env.get('BREVO_SENDER_EMAIL') || '').trim();
  if (!brevoKey || !brevoFrom) return json({ ok: true, sent: false, reason: 'not_configured', link });

  try {
    const sent = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { email: brevoFrom, name: Deno.env.get('BREVO_SENDER_NAME') || 'Temporu' },
        to: [{ email: payload.email }],
        subject: mail.subject,
        htmlContent: mail.html,
        textContent: mail.text,
      }),
    });
    if (!sent.ok) return json({ ok: true, sent: false, reason: 'provider_error', link });
  } catch (_err) {
    return json({ ok: true, sent: false, reason: 'provider_error', link });
  }

  return json({ ok: true, sent: true, reason: '', link });
});
