/**
 * Correo de confirmación de una cita.
 * Va al correo que el cliente dejó al reservar. Lleva lo que eligió,
 * su código y la liga que ya existe para cambiar o cancelar.
 * No incluye contraseñas ni datos de otras citas.
 */

const GIROS = {
  barberia: {
    label: 'Barbería',
    place: 'la barbería',
    staffOne: 'barbero',
    hero: 'poses/barberia-confirmada.webp',
    heroAlt: 'Mascota de Temporu con la cita de la barbería confirmada',
  },
  salon: {
    label: 'Salón',
    place: 'el salón',
    staffOne: 'estilista',
    hero: 'poses/salon-confirmada.webp',
    heroAlt: 'Mascota de Temporu con la cita del salón confirmada',
  },
  unas: {
    label: 'Uñas',
    place: 'el estudio',
    staffOne: 'manicurista',
    hero: 'poses/unas-confirmada.webp',
    heroAlt: 'Mascota de Temporu con la cita del estudio confirmada',
  },
};

const GENERIC = {
  label: 'Negocio',
  place: 'el negocio',
  staffOne: 'persona',
  hero: 'poses/general-avisos.webp',
  heroAlt: 'Mascota de Temporu con la cita confirmada',
};

const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$/;
const SECRET_KEYS = ['password', 'pass', 'contrasena', 'contraseña', 'clave', 'api_key', 'apikey'];
const FONT = '\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif';

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function giroOf(id) {
  return GIROS[id] || GENERIC;
}

function cap(value) {
  const text = String(value || '');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

function clip(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function t12(hhmm) {
  const parts = String(hhmm || '00:00').split(':');
  const h = Number(parts[0]);
  const mm = String(parts[1] || '00').padStart(2, '0').slice(0, 2);
  const hour = Number.isFinite(h) ? h : 0;
  const ap = hour >= 12 ? 'p.m.' : 'a.m.';
  let h12 = hour % 12;
  if (h12 === 0) h12 = 12;
  return h12 + ':' + mm + ' ' + ap;
}

function longDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!match) return '';
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(dt.getTime())) return '';
  return DOW[dt.getUTCDay()] + ' ' + Number(match[3]) + ' de ' + MON[dt.getUTCMonth()];
}

function durTxt(d) {
  const mins = Number(d) || 0;
  if (mins <= 0) return '';
  if (mins < 60) return mins + ' min';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}

function money(n) {
  const value = Math.round(Number(n) || 0);
  return '$' + value.toLocaleString('es-MX');
}

function phonePretty(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length !== 10) return '';
  return '+52 ' + digits.slice(0, 3) + ' ' + digits.slice(3, 6) + ' ' + digits.slice(6);
}

function firstName(name) {
  return clip(name, 80).split(/\s+/)[0] || '';
}

function manageUrl(code, origin) {
  const clean = clip(code, 12).toUpperCase();
  if (!CODE_RE.test(clean)) return '';
  return (origin || 'https://temporu.com') + '/cita.html?codigo=' + clean;
}

function asset(base, file) {
  return String(base || 'https://temporu.com/app/assets/brand').replace(/\/$/, '') + '/' + file;
}

function img(src, alt, width) {
  return '<img src="' + esc(src) + '" alt="' + esc(alt) + '" width="' + width + '" style="width:' + width + 'px;max-width:100%;height:auto;display:block;border:0;margin:0 auto;">';
}

function button(href, label, bg) {
  return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 10px;"><tr>'
    + '<td bgcolor="' + bg + '" align="center" style="border-radius:14px;">'
    + '<a href="' + esc(href) + '" style="display:block;padding:16px 18px;font-family:' + FONT + ';font-size:16px;font-weight:700;line-height:1.2;color:#ffffff;text-decoration:none;">'
    + esc(label) + '</a></td></tr></table>';
}

function detail(label, value) {
  if (!value) return '';
  return '<tr>'
    + '<td style="padding:9px 0;border-bottom:1px solid #E6E4DF;font-family:' + FONT + ';font-size:13px;line-height:1.35;color:#8A8378;width:42%;vertical-align:top;">' + label + '</td>'
    + '<td style="padding:9px 0 9px 12px;border-bottom:1px solid #E6E4DF;font-family:' + FONT + ';font-size:15px;line-height:1.35;font-weight:600;color:#162A22;vertical-align:top;">' + value + '</td>'
    + '</tr>';
}

function changeLine(hours) {
  const n = Number(hours);
  if (!Number.isFinite(n) || n < 0) return 'Desde esa liga puedes cambiar el horario o cancelar la cita.';
  if (n === 0) return 'Puedes cambiar el horario o cancelar hasta la hora de la cita.';
  if (n === 1) return 'Puedes cambiar el horario o cancelar hasta 1 hora antes.';
  return 'Puedes cambiar el horario o cancelar hasta ' + Math.round(n) + ' horas antes.';
}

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
      throw new Error('El correo de la cita no puede incluir secretos.');
    }
  }
}

export function renderCitaEmail(input, options) {
  const raw = input && typeof input === 'object' ? input : {};
  const secrets = pulledSecrets(raw);
  const opts = options || {};
  const giro = giroOf(raw.giroId);
  const business = clip(raw.businessName || raw.name, 80) || 'Tu cita';
  const client = clip(raw.clientName, 80);
  const hello = firstName(client);
  const email = clip(raw.email, 320);
  const address = clip(raw.address, 200);
  const service = clip(raw.serviceName, 80);
  const staff = clip(raw.staffName, 80) || 'Quien esté libre';
  const dateLabel = cap(longDate(raw.date));
  const start = t12(raw.start);
  const end = raw.end ? t12(raw.end) : '';
  const when = end ? start + ' a ' + end : start;
  const duration = durTxt(raw.durationMin);
  const price = money(raw.price);
  const phone = phonePretty(raw.whatsapp);
  const businessPhone = phonePretty(raw.businessWhatsapp);
  const code = clip(raw.code, 12).toUpperCase();
  const url = manageUrl(code, opts.publicOrigin);
  const where = address ? business + ' · ' + address : business;
  const hoursLine = changeLine(raw.cancelHours);
  const base = opts.assetBase || 'https://temporu.com/app/assets/brand';
  const subject = 'Tu cita en ' + business + ' quedó confirmada';
  const preheader = (dateLabel ? dateLabel + ', ' + start + '. ' : '') + (code ? 'Tu código es ' + code + '.' : 'Aquí están los datos de tu cita.');
  const lead = 'Ya quedó apartada tu cita en ' + giro.place + '.';

  const rows = [
    detail('Servicio', esc(service)),
    detail('Día', esc(dateLabel)),
    detail('Hora', esc(when)),
    detail('Duración', esc(duration)),
    detail(esc(cap(giro.staffOne)), esc(staff)),
    detail('Precio', esc(price)),
    detail('Dónde', esc(where)),
    detail('A nombre de', esc(client)),
    detail('Tu <i>WhatsApp</i>', esc(phone)),
    detail('Tu correo', esc(email)),
    businessPhone ? detail('<i>WhatsApp</i> del negocio', esc(businessPhone)) : '',
  ].join('');

  const actions = url
    ? button(url, 'Cambiar horario', '#1B4332')
      + button(url, 'Cancelar cita', '#E07A5F')
      + '<p style="margin:4px 0 0;font-family:' + FONT + ';font-size:13px;line-height:1.45;color:#5A5E5B;">Las dos abren la misma liga de tu cita. ' + esc(hoursLine) + '</p>'
      + '<p style="margin:8px 0 0;font-family:' + FONT + ';font-size:13px;line-height:1.45;color:#5A5E5B;word-break:break-word;">' + esc(url).replace('?codigo=', '?<wbr>codigo=') + '</p>'
    : '<p style="margin:0;font-family:' + FONT + ';font-size:14px;line-height:1.45;color:#5A5E5B;">Guarda tu código para cambiar el horario o cancelar.</p>';

  const html = '<!doctype html><html lang="es-MX"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="color-scheme" content="light">'
    + '<title>' + esc(subject) + '</title>'
    + '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,500;1,700&display=swap" rel="stylesheet">'
    + '<style>@media only screen and (max-width:480px){.shell{width:100%!important}.px{padding-left:16px!important;padding-right:16px!important}.h1{font-size:26px!important}}</style>'
    + (opts.extraHead || '')
    + '</head><body style="margin:0;padding:0;background:#F9F9F7;">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F9F9F7;">' + esc(preheader) + '</div>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#F9F9F7;margin:0;padding:0;">'
    + '<tr><td align="center" style="padding:20px 12px;">'
    + '<table role="presentation" class="shell" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:28px;overflow:hidden;border:1px solid #E6E4DF;">'
    + '<tr><td class="px" style="background:#1B4332;padding:26px 24px 12px;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>'
    + '<td style="vertical-align:middle;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#D4AF6A;">Temporu · ' + esc(giro.label) + '</p>'
    + '<h1 class="h1" style="margin:8px 0 0;font-family:' + FONT + ';font-size:28px;line-height:1.15;font-weight:500;color:#ffffff;">' + esc(business) + '</h1>'
    + '</td>'
    + '<td width="52" style="vertical-align:top;text-align:right;">'
    + img(asset(base, 'app-icon-temporu-192.png'), 'Temporu', 44)
    + '</td></tr></table>'
    + '<p style="margin:12px 0 0;font-family:' + FONT + ';font-size:16px;line-height:1.45;color:#E4EFE8;">' + esc(lead) + '</p>'
    + '</td></tr>'
    + '<tr><td style="background:#1B4332;padding:8px 24px 0;"><div style="height:4px;background:#D4AF6A;border-radius:99px;line-height:4px;font-size:0;">&nbsp;</div></td></tr>'
    + '<tr><td align="center" style="background:#F9F9F7;padding:16px 24px 4px;">'
    + img(asset(base, giro.hero), giro.heroAlt, 148)
    + '</td></tr>'
    + '<tr><td class="px" style="padding:8px 24px 6px;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:18px;line-height:1.4;font-weight:600;color:#1B4332;">Hola' + (hello ? ', ' + esc(hello) : '') + '.</p>'
    + '<p style="margin:6px 0 0;font-family:' + FONT + ';font-size:15px;line-height:1.5;color:#162A22;">Esto fue lo que elegiste. Guarda tu código: con él cambias el horario o cancelas desde el teléfono.</p>'
    + '</td></tr>'
    + '<tr><td class="px" style="padding:8px 24px 8px;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#F9F9F7;border:1px solid #E6E4DF;border-radius:18px;">'
    + '<tr><td style="padding:14px 16px 6px;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#D4AF6A;">Tu cita</p>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">' + rows + '</table>'
    + '</td></tr></table>'
    + '</td></tr>'
    + '<tr><td class="px" style="padding:8px 24px 8px;">'
    + '<p style="margin:0 0 4px;font-family:' + FONT + ';font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#D4AF6A;text-align:center;">Tu código</p>'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:22px;line-height:1.3;font-weight:700;letter-spacing:0.12em;color:#1B4332;text-align:center;">' + esc(code) + '</p>'
    + '</td></tr>'
    + '<tr><td class="px" style="padding:4px 24px 22px;">' + actions + '</td></tr>'
    + '<tr><td align="center" class="px" style="padding:8px 24px 26px;background:#F9F9F7;">'
    + img(asset(base, 'logo-temporu-verde.webp'), 'Temporu', 112)
    + '<p style="margin:8px 0 0;font-family:' + FONT + ';font-size:12px;line-height:1.4;color:#8E928F;">Hecho con Temporu. Este correo no pide contraseña.</p>'
    + '</td></tr>'
    + '</table></td></tr></table></body></html>';

  const text = [
    subject,
    '',
    'Hola' + (hello ? ', ' + hello : '') + '.',
    lead + ' Esto fue lo que elegiste.',
    '',
    'Servicio: ' + service,
    'Día: ' + dateLabel,
    'Hora: ' + when,
    duration ? 'Duración: ' + duration : null,
    cap(giro.staffOne) + ': ' + staff,
    'Precio: ' + price,
    'Dónde: ' + where,
    client ? 'A nombre de: ' + client : null,
    phone ? 'WhatsApp: ' + phone : null,
    email ? 'Correo: ' + email : null,
    businessPhone ? 'WhatsApp del negocio: ' + businessPhone : null,
    '',
    'Tu código',
    code,
    '',
    'Cambiar horario o cancelar',
    url,
    hoursLine,
    'Cambiar horario y cancelar abren la misma liga.',
    '',
    'Hecho con Temporu. Este correo no pide contraseña.',
  ].filter((line) => line != null).join('\n');

  assertClean(html, text, secrets);
  return {
    subject,
    html,
    text,
    manageUrl: url,
    giroId: GIROS[raw.giroId] ? raw.giroId : 'general',
  };
}
