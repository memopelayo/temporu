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
const CODE_RE = /^(?:[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$/;
const SECRET_KEYS = ['password', 'pass', 'contrasena', 'contraseña', 'clave', 'api_key', 'apikey'];
const FONT = '\'Plus Jakarta Sans\',\'Segoe UI\',Helvetica,Arial,sans-serif';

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
  const clean = clip(code, 64).toUpperCase();
  if (!CODE_RE.test(clean)) return '';
  return (origin || 'https://temporu.com') + '/cita.html?codigo=' + clean;
}

function asset(base, file) {
  return String(base || 'https://temporu.com/app/assets/brand').replace(/\/$/, '') + '/' + file;
}

function img(src, alt, width, height) {
  return '<img src="' + esc(src) + '" alt="' + esc(alt) + '" width="' + width + '" height="' + height + '" bgcolor="#FFFFFF" style="width:' + width + 'px;height:auto;display:block;border:0;margin:0 auto;background:#FFFFFF;">';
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
  const code = clip(raw.code, 64).toUpperCase();
  const rawRef=clip(raw.referenceCode,64).toUpperCase();
  const reference=/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(rawRef)?rawRef:'';
  const url = manageUrl(code, opts.publicOrigin);
  const where = address ? business + ' · ' + address : business;
  const hoursLine = changeLine(raw.cancelHours);
  const base = opts.assetBase || 'https://temporu.com/app/assets/brand';
  const subject = 'Tu cita en ' + business + ' quedó confirmada';
  const preheader = (dateLabel ? dateLabel + ', ' + start + '. ' : '') + (reference ? 'Tu referencia es ' + reference + '.' : 'Aquí están los datos de tu cita.');
  const lead = 'Ya quedó apartada tu cita en ' + giro.place + '.';

  const item = (label, value, last) => {
    if (!value) return '';
    return '<tr><td style="padding:12px 0;' + (last ? '' : 'border-bottom:1px solid #EAE7E1;') + '">'
      + '<p style="margin:0 0 2px;font-family:' + FONT + ';font-size:12px;line-height:1.4;color:#8A8478;">' + label + '</p>'
      + '<p style="margin:0;font-family:' + FONT + ';font-size:15px;line-height:1.45;font-weight:500;color:#162A22;">' + value + '</p>'
      + '</td></tr>';
  };
  const serviceLine = [esc(service), esc(duration), esc(price)].filter(Boolean).join(' · ');
  const rows = [
    item('Fecha', esc(dateLabel)),
    item('Hora', esc(when)),
    item('Servicio', serviceLine),
    item(esc(cap(giro.staffOne)), esc(staff)),
    item('Dirección', esc(where)),
    item('A nombre de', esc(client)),
    item('Tu <i>WhatsApp</i>', esc(phone)),
    item('Tu correo', esc(email)),
    item('<i>WhatsApp</i> del negocio', esc(businessPhone), true),
  ].join('');

  const actions = url
    ? '<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto;"><tr>'
      + '<td align="center" bgcolor="#1B4332" style="background:#1B4332;border-radius:10px;">'
      + '<a href="' + esc(url) + '" style="display:inline-block;padding:13px 24px;font-family:' + FONT + ';font-size:15px;line-height:1.2;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;">Cambiar horario o cancelar</a>'
      + '</td></tr></table>'
      + '<p style="margin:14px 0 0;font-family:' + FONT + ';font-size:13px;line-height:1.55;color:#6E7470;">' + esc(hoursLine) + '</p>'
    : '<p style="margin:0;font-family:' + FONT + ';font-size:14px;line-height:1.45;color:#6E7470;">Pide al negocio una liga personal para cambiar el horario o cancelar.</p>';
  const fallback = url
    ? '<p style="margin:0;font-family:' + FONT + ';font-size:12px;line-height:1.55;color:#6E7470;">Si el botón no abre, copia este enlace en tu teléfono:</p>'
      + '<p style="margin:6px 0 0;font-family:' + FONT + ';font-size:12px;line-height:1.55;color:#5A6B63;word-break:normal;overflow-wrap:normal;"><a href="' + esc(url) + '" style="color:#5A6B63;text-decoration:underline;text-decoration-color:#D5D1C9;">' + esc(url).replace(/([/:?#=&])/g, '$1<wbr>') + '</a></p>'
    : '<p style="margin:0;font-family:' + FONT + ';font-size:12px;line-height:1.55;color:#6E7470;">Este correo no pide contraseña.</p>';

  const html = '<!doctype html><html lang="es-MX"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="color-scheme" content="light only">'
    + '<meta name="supported-color-schemes" content="light only">'
    + '<title>' + esc(subject) + '</title>'
    + '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,500&display=swap" rel="stylesheet">'
    + '<style>:root{color-scheme:light only}@media only screen and (max-width:480px){.shell{width:100%!important}.px{padding-left:24px!important;padding-right:24px!important}}a{color:#5A6B63}</style>'
    + (opts.extraHead || '')
    + '</head><body style="margin:0;padding:0;background:#F9F9F7;-webkit-text-size-adjust:100%;">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F9F9F7;">' + esc(preheader) + '</div>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F9F9F7" style="background:#F9F9F7;margin:0;padding:0;">'
    + '<tr><td align="center" style="padding:28px 14px 20px;">'
    + '<table role="presentation" class="shell" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#FFFFFF" style="width:100%;max-width:520px;background:#FFFFFF;border:1px solid #EAE7E1;border-radius:16px;">'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:30px 32px 22px;background:#FFFFFF;border-radius:16px 16px 0 0;">'
    + img(asset(base, 'logo-temporu-email.png'), 'Temporu', 132, 41)
    + '</td></tr>'
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:0 32px;background:#FFFFFF;"><div style="height:1px;line-height:1px;font-size:0;background:#EAE7E1;">&nbsp;</div></td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:28px 32px 0;background:#FFFFFF;">'
    + img(asset(base, 'mascota-avisos-email.png'), giro.heroAlt, 100, 102)
    + '</td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:22px 32px 0;background:#FFFFFF;">'
    + '<p style="margin:0 0 8px;font-family:' + FONT + ';font-size:11px;line-height:1.4;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#B08948;">Cita confirmada</p>'
    + '<h1 style="margin:0;font-family:' + FONT + ';font-size:23px;line-height:1.28;font-weight:600;letter-spacing:-0.02em;color:#162A22;">' + esc(subject) + '</h1>'
    + '</td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:12px 36px 0;background:#FFFFFF;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:15px;line-height:1.6;color:#33413B;">Hola' + (hello ? ', ' + esc(hello) : '') + '. ' + esc(lead) + ' Esto fue lo que elegiste.</p>'
    + '</td></tr>'
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:24px 32px 0;background:#FFFFFF;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#FCFCFA" style="background:#FCFCFA;border:1px solid #EAE7E1;border-radius:12px;">'
    + '<tr><td style="padding:6px 18px 4px;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">' + rows + '</table>'
    + '</td></tr>'
    + '<tr><td align="center" style="padding:4px 18px 18px;">'
    + '<div style="height:1px;line-height:1px;font-size:0;background:#EAE7E1;margin:0 0 14px;">&nbsp;</div>'
    + '<p style="margin:0 0 4px;font-family:' + FONT + ';font-size:11px;line-height:1.4;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#B08948;">Referencia de cita</p>'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:20px;line-height:1.3;font-weight:600;letter-spacing:0.16em;color:#1B4332;">' + esc(reference||'—') + '</p>'
    + '</td></tr></table></td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:24px 32px 0;background:#FFFFFF;">' + actions + '</td></tr>'
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:26px 32px 0;background:#FFFFFF;"><div style="height:1px;line-height:1px;font-size:0;background:#EAE7E1;">&nbsp;</div></td></tr>'
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:16px 32px 28px;background:#FFFFFF;border-radius:0 0 16px 16px;">' + fallback + '</td></tr>'
    + '</table>'
    + '<table role="presentation" class="shell" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:520px;">'
    + '<tr><td align="center" style="padding:22px 16px 8px;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:12px;line-height:1.5;letter-spacing:0.01em;color:#8A8F8B;">Temporu · Agenda para negocios</p>'
    + '<p style="margin:3px 0 0;font-family:' + FONT + ';font-size:12px;line-height:1.5;color:#8A8F8B;"><a href="mailto:hola@temporu.com" style="color:#8A8F8B;text-decoration:none;">hola@temporu.com</a></p>'
    + '</td></tr></table>'
    + '</td></tr></table></body></html>';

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
    'Referencia de cita',
    reference||'—',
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
