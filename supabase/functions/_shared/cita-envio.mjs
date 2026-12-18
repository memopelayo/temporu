/**
 * Envío de la confirmación de cita por Brevo.
 * Apagado mientras falte el interruptor o las llaves.
 * No lee RESUMEN_EMAIL_ENABLED: el resumen del alta queda como está.
 *
 * Para prenderlo, ya con cuenta de Brevo y remitente verificado:
 *   CITA_EMAIL_ENABLED=true
 *   BREVO_API_KEY
 *   BREVO_SENDER_EMAIL
 *   BREVO_SENDER_NAME   opcional; si no está, se usa Temporu
 */

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

function envOf(env) {
  return env && typeof env === 'object' ? env : {};
}

export function citaEmailReady(env) {
  const src = envOf(env);
  const key = String(src.BREVO_API_KEY || '').trim();
  const from = String(src.BREVO_SENDER_EMAIL || '').trim();
  return src.CITA_EMAIL_ENABLED === 'true' && key.length > 0 && from.length > 0;
}

export function citaSendPlan(row, env) {
  if (!row) return { action: 'skip', sent: false, reason: 'not_found' };
  if (row.status === 'cancelada') return { action: 'skip', sent: false, reason: 'cancelada' };
  const email = String(row.email || '').trim();
  if (!email) return { action: 'skip', sent: false, reason: 'no_email' };
  if (row.sentAt) return { action: 'skip', sent: true, reason: 'already_sent' };
  if (!citaEmailReady(env)) return { action: 'skip', sent: false, reason: 'not_configured' };
  return { action: 'send', sent: false, reason: '' };
}

function emailOk(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 320;
}

export async function deliverCitaEmail(mail, to, env, fetchImpl) {
  const src = envOf(env);
  if (!citaEmailReady(src)) return { sent: false, reason: 'not_configured' };
  const email = String(to || '').trim().toLowerCase();
  if (!emailOk(email)) return { sent: false, reason: 'no_email' };
  const message = mail && typeof mail === 'object' ? mail : {};
  const send = fetchImpl || fetch;
  let sent;
  try {
    sent = await send(BREVO_URL, {
      method: 'POST',
      headers: {
        'api-key': String(src.BREVO_API_KEY).trim(),
        accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: {
          email: String(src.BREVO_SENDER_EMAIL).trim(),
          name: String(src.BREVO_SENDER_NAME || '').trim() || 'Temporu',
        },
        to: [{ email }],
        subject: String(message.subject || 'Tu cita quedó confirmada'),
        htmlContent: String(message.html || ''),
        textContent: String(message.text || ''),
      }),
    });
  } catch (_err) {
    return { sent: false, reason: 'provider_error' };
  }
  if (!sent || sent.ok !== true) return { sent: false, reason: 'provider_error' };
  return { sent: true, reason: '' };
}
