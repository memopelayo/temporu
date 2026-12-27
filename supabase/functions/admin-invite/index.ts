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
    assetBase: runtime.origin + '/app/assets/brand',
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

function esc(value: string) {
  return String(value || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c] as string));
}

function renderInviteMail(input: { businessName: string; adminName: string; link: string; assetBase: string }) {
  const name = esc(input.businessName || 'tu negocio');
  const who = esc(input.adminName || '');
  const link = esc(input.link);
  const subject = 'Te invitaron a administrar ' + (input.businessName || 'un negocio') + ' en Temporu';
  const html = '<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + esc(subject) + '</title></head>'
    + '<body style="margin:0;padding:0;background:#F9F9F7;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F9F9F7"><tr><td align="center" style="padding:28px 14px;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#FFFFFF" style="max-width:520px;background:#FFFFFF;border:1px solid #EAE7E1;border-radius:16px;">'
    + '<tr><td align="center" style="padding:30px 32px 18px;"><img src="' + esc(input.assetBase) + '/logo-temporu-email.png" alt="Temporu" width="132" style="display:block;border:0;"></td></tr>'
    + '<tr><td style="padding:0 32px;"><div style="height:1px;background:#D4AF6A;">&nbsp;</div></td></tr>'
    + '<tr><td align="center" style="padding:28px 32px 0;"><img src="' + esc(input.assetBase) + '/mascota-cafe-email.png" alt="Mascota de Temporu" width="100" style="display:block;border:0;"></td></tr>'
    + '<tr><td align="center" style="padding:22px 32px 0;"><h1 style="margin:0;font-family:\'Plus Jakarta Sans\',Helvetica,Arial,sans-serif;font-size:23px;color:#162A22;">Te invitaron a administrar</h1></td></tr>'
    + '<tr><td align="center" style="padding:12px 36px 0;"><p style="margin:0;font-family:\'Plus Jakarta Sans\',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#33413B;">'
    + (who ? who + ', t' : 'T') + 'e invitaron a administrar <b>' + name + '</b>. Entra con este correo, crea tu contraseña si hace falta y acepta la invitación.</p></td></tr>'
    + '<tr><td align="center" style="padding:22px 32px 28px;"><a href="' + link + '" style="display:inline-block;padding:13px 24px;background:#1B4332;color:#FFFFFF;text-decoration:none;border-radius:10px;font-family:\'Plus Jakarta Sans\',Helvetica,Arial,sans-serif;font-weight:600;">Abrir Temporu</a>'
    + '<p style="margin:14px 0 0;font-family:\'Plus Jakarta Sans\',Helvetica,Arial,sans-serif;font-size:12px;color:#5A6B63;word-break:break-all;">' + link + '</p></td></tr>'
    + '</table></td></tr></table></body></html>';
  const text = [subject, '', 'Entra con este correo y acepta la invitación:', input.link].join('\n');
  return { subject, html, text };
}
