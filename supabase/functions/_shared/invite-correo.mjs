/**
 * Correo de invitación al administrador de un negocio.
 * No incluye contraseña: la persona la crea al abrir la liga.
 */

import {
  FONT, MUTED,
  asset, button, copyLink, esc, headerBlock, icon, noteBox, tintCard, wrapEmail,
} from './correo-layout.mjs';

const SECRET_KEYS = ['password', 'pass', 'contrasena', 'contraseña', 'clave'];

function pulledSecrets(input) {
  const secrets = [];
  const data = input && typeof input === 'object' ? input : {};
  for (const key of Object.keys(data)) {
    if (SECRET_KEYS.indexOf(String(key).toLowerCase()) >= 0) {
      const value = data[key];
      if (typeof value === 'string' && value) secrets.push(value);
    }
  }
  return secrets;
}

function assertClean(html, text, secrets) {
  const blob = html + '\n' + text;
  for (let i = 0; i < secrets.length; i++) {
    if (blob.indexOf(secrets[i]) >= 0) {
      throw new Error('El correo de invitación no puede incluir la contraseña.');
    }
  }
}

function safeUrl(url) {
  const value = String(url || '').trim();
  if (/^https:\/\/temporu\.com\//.test(value)) return value;
  if (/^https:\/\/temporu-booking-router-test\.memopelayo\.workers\.dev\//.test(value)) return value;
  if (/^https:\/\/temporu-pro-test\.memopelayo\.workers\.dev\//.test(value)) return value;
  return '';
}

export function renderInviteMail(input, options) {
  const raw = input && typeof input === 'object' ? input : {};
  const secrets = pulledSecrets(raw);
  const opts = options || {};
  const business = String(raw.businessName || 'tu negocio').trim().slice(0, 80);
  const who = String(raw.adminName || '').trim().slice(0, 80);
  const link = safeUrl(raw.link);
  const base = opts.assetBase || raw.assetBase || 'https://temporu.com/app/assets/brand';
  const subject = 'Te invitaron a administrar ' + business + ' en Temporu';
  const hello = who ? esc(who) + ', te' : 'Te';
  const lead = hello + ' invitaron a administrar <b>' + esc(business) + '</b>. Entra con este correo, crea tu contraseña si hace falta y acepta la invitación.';

  const inner = headerBlock({
    logoSrc: asset(base, 'logo-temporu-email.png'),
    mascotSrc: asset(base, 'mascota-cafe-email.png'),
    mascotAlt: 'Mascota de Temporu',
    kicker: 'Invitación',
    title: 'Te invitaron a administrar',
    lead,
    base,
  })
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:22px 28px 0;background:#FFFFFF;">'
    + tintCard(
      (link
        ? '<p style="margin:0 0 16px;font-family:' + FONT + ';font-size:11px;line-height:1.4;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#B08948;text-align:center;">'
          + icon(base, 'shield', '') + '&nbsp;&nbsp;Tu acceso</p>'
          + button(link, 'Abrir Temporu', false) + copyLink(link)
        : ''),
      true,
    )
    + '</td></tr>'
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:22px 28px 28px;background:#FFFFFF;border-radius:0 0 18px 18px;">'
    + noteBox('Si no esperabas esta invitación, ignora el correo. Temporu nunca te pide tu contraseña por correo ni por mensaje.', icon(base, 'shield', ''))
    + '<p style="margin:14px 0 0;font-family:' + FONT + ';font-size:13px;line-height:1.55;color:' + MUTED + ';text-align:center;">Entra con el mismo correo al que llegó esta invitación.</p>'
    + '</td></tr>';

  const html = wrapEmail({
    subject,
    preheader: 'Te invitaron a administrar ' + business + '. Abre la liga en tu teléfono. La contraseña no viene en este correo.',
    inner,
    extraHead: opts.extraHead || '',
  });

  const text = [
    subject,
    '',
    (who ? who + ', te' : 'Te') + ' invitaron a administrar ' + business + '.',
    'Entra con este correo, crea tu contraseña si hace falta y acepta la invitación.',
    '',
    link,
    '',
    'Si no esperabas esta invitación, ignora el correo. Temporu nunca te pide tu contraseña por correo ni por mensaje.',
    '',
    'Hecho con Temporu',
  ].join('\n');

  assertClean(html, text, secrets);
  return { subject, html, text };
}