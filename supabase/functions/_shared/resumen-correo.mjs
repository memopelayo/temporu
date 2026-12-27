/**
 * Correo de resumen al terminar el alta.
 * Va al correo del cliente. No incluye la contraseña: solo existe
 * en la pantalla, el tiempo de crear la cuenta, y luego queda cifrada.
 */

const GIROS = {
  barberia: {
    label: 'Barbería',
    place: 'la barbería',
    staffOne: 'barbero',
    staffMany: 'barberos',
    hero: 'poses/barberia-selector.webp',
    mid: 'poses/barberia-confirmada.webp',
    foot: 'poses/general-maletin.webp',
    heroAlt: 'Mascota de Temporu en la barbería',
    midAlt: 'Mascota de Temporu con la agenda de la barbería lista',
  },
  salon: {
    label: 'Salón',
    place: 'el salón',
    staffOne: 'estilista',
    staffMany: 'estilistas',
    hero: 'poses/salon-selector.webp',
    mid: 'poses/salon-confirmada.webp',
    foot: 'poses/general-cafe-laptop.webp',
    heroAlt: 'Mascota de Temporu en el salón',
    midAlt: 'Mascota de Temporu con la agenda del salón lista',
  },
  unas: {
    label: 'Uñas',
    place: 'el estudio',
    staffOne: 'manicurista',
    staffMany: 'manicuristas',
    hero: 'poses/unas-selector.webp',
    mid: 'poses/unas-confirmada.webp',
    foot: 'poses/general-libro.webp',
    heroAlt: 'Mascota de Temporu en el estudio de uñas',
    midAlt: 'Mascota de Temporu con la agenda del estudio lista',
  },
};

const GENERIC = {
  label: 'Negocio',
  place: 'el negocio',
  staffOne: 'persona',
  staffMany: 'personas',
  hero: 'poses/general-maletin.webp',
  mid: 'poses/general-avisos.webp',
  foot: 'poses/general-libro.webp',
  heroAlt: 'Mascota de Temporu',
  midAlt: 'Mascota de Temporu con la agenda lista',
};

const SECRET_KEYS = ['password', 'pass', 'contrasena', 'contraseña', 'clave'];
const MAX_SERVICES = 6;

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function giroOf(id) {
  return GIROS[id] || GENERIC;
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

function hoursLine(days) {
  const list = Array.isArray(days) ? days : [];
  const by = (dow) => list.find((d) => Number(d.dow) === dow) || { closed: true, open: '00:00', close: '00:00' };
  const bit = (day, label) => (day.closed ? label + ' cerrado' : label + ' ' + t12(day.open) + ' a ' + t12(day.close));
  const week = by(1);
  if (week.closed) return 'El horario quedó por revisar en la agenda.';
  return 'Lun a vie ' + t12(week.open) + ' a ' + t12(week.close) + ' · ' + bit(by(6), 'sáb') + ' · ' + bit(by(0), 'dom');
}

function money(n) {
  const value = Math.round(Number(n) || 0);
  return '$' + value.toLocaleString('es-MX');
}

function durTxt(d) {
  const mins = Number(d) || 0;
  if (mins < 60) return mins + ' min';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}

function lista(names) {
  const clean = names.filter(Boolean);
  if (clean.length <= 1) return clean[0] || '';
  if (clean.length === 2) return clean[0] + ' y ' + clean[1];
  return clean.slice(0, -1).join(', ') + ' y ' + clean[clean.length - 1];
}

function staffSentence(giro, staff) {
  const names = (staff || []).map((p) => String(p.name || '').trim()).filter(Boolean);
  const n = names.length;
  const word = n === 1 ? giro.staffOne : giro.staffMany;
  const verb = n === 1 ? 'Quedó' : 'Quedaron';
  const who = n ? ': ' + lista(names) : '';
  return verb + ' ' + n + ' ' + word + who + '.';
}

function safeUrl(url) {
  const value = String(url || '').trim();
  if (/^https:\/\/temporu\.com\//.test(value)) return value;
  if (/^https:\/\/temporu-booking-router-test\.memopelayo\.workers\.dev\//.test(value)) return value;
  return '';
}

function planLabel(id) {
  if (id === 'solo') return 'Solo';
  if (id === 'barberia') return 'Team';
  if (id === 'pro') return 'Pro';
  return '';
}

function asset(base, file) {
  return String(base || 'https://temporu.com/app/assets/brand').replace(/\/$/, '') + '/' + file;
}

const FONT = '\'Plus Jakarta Sans\',\'Segoe UI\',Helvetica,Arial,sans-serif';

function img(src, alt, width, height) {
  return '<img src="' + esc(src) + '" alt="' + esc(alt) + '" width="' + width + '" height="' + height + '" bgcolor="#FFFFFF" style="width:' + width + 'px;height:auto;display:block;border:0;margin:0 auto;background:#FFFFFF;">';
}

function button(href, label, outline) {
  const cell = outline
    ? '<td align="center" bgcolor="#FFFFFF" style="background:#FFFFFF;border:1px solid #1B4332;border-radius:10px;">'
    : '<td align="center" bgcolor="#1B4332" style="background:#1B4332;border-radius:10px;">';
  const color = outline ? '#1B4332' : '#FFFFFF';
  const pad = outline ? '12px 22px' : '13px 24px';
  return '<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto;"><tr>'
    + cell
    + '<a href="' + esc(href) + '" style="display:inline-block;padding:' + pad + ';font-family:' + FONT + ';font-size:15px;line-height:1.2;font-weight:600;color:' + color + ';text-decoration:none;border-radius:10px;">'
    + esc(label) + '</a></td></tr></table>';
}

function breakUrl(url) {
  return esc(url).replace(/([/:?#=&])/g, '$1<wbr>');
}

function footer() {
  return '<table role="presentation" class="shell" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:520px;">'
    + '<tr><td align="center" style="padding:22px 16px 8px;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:12px;line-height:1.5;letter-spacing:0.01em;color:#8A8F8B;">Temporu · Agenda para negocios</p>'
    + '<p style="margin:3px 0 0;font-family:' + FONT + ';font-size:12px;line-height:1.5;color:#8A8F8B;"><a href="mailto:hola@temporu.com" style="color:#8A8F8B;text-decoration:none;">hola@temporu.com</a></p>'
    + '</td></tr></table>';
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
      throw new Error('El correo de resumen no puede incluir la contraseña.');
    }
  }
}

export function renderResumenEmail(input, options) {
  const raw = input && typeof input === 'object' ? input : {};
  const secrets = pulledSecrets(raw);
  const opts = options || {};
  const giro = giroOf(raw.giroId);
  const name = String(raw.name || 'Tu negocio').trim().slice(0, 80);
  const email = String(raw.email || '').trim().slice(0, 320);
  const plan = planLabel(raw.planId);
  const address = String(raw.address || '').trim().slice(0, 200);
  const ownerUrl = safeUrl(raw.ownerUrl);
  const bookUrl = safeUrl(raw.bookUrl);
  const staff = Array.isArray(raw.staff) ? raw.staff : [];
  const services = (Array.isArray(raw.services) ? raw.services : [])
    .filter((s) => String(s.name || '').trim())
    .slice(0, 40);
  const shown = services.slice(0, MAX_SERVICES);
  const extra = services.length - shown.length;
  const hours = hoursLine(raw.hours);
  const staffLine = staffSentence(giro, staff);
  const base = opts.assetBase || 'https://temporu.com/app/assets/brand';
  const lead = 'Ya quedó lista la agenda de ' + giro.place + '.';
  const subject = 'Ya quedó la agenda de ' + name;

  const serviceRows = shown.map((s) => '<tr>'
    + '<td style="padding:10px 0;border-bottom:1px solid #EAE7E1;font-family:' + FONT + ';font-size:15px;line-height:1.4;color:#162A22;">' + esc(s.name) + '</td>'
    + '<td style="padding:10px 0 10px 12px;border-bottom:1px solid #EAE7E1;font-family:' + FONT + ';font-size:13px;line-height:1.4;color:#6E7470;text-align:right;white-space:nowrap;">'
    + esc(durTxt(s.durationMin != null ? s.durationMin : s.duration_min)) + ' · ' + esc(money(s.price != null ? s.price : s.price_mxn))
    + '</td></tr>').join('');
  const more = extra > 0
    ? '<p style="margin:10px 0 0;font-family:' + FONT + ';font-size:13px;line-height:1.45;color:#6E7470;">Y ' + extra + ' más, en la agenda.</p>'
    : '';

  const rule = '<tr><td class="px" bgcolor="#FFFFFF" style="padding:26px 32px 0;background:#FFFFFF;">'
    + '<div style="height:1px;line-height:1px;font-size:0;background:#EAE7E1;">&nbsp;</div></td></tr>';
  const body = (content) => '<p style="margin:0;font-family:' + FONT + ';font-size:15px;line-height:1.55;color:#33413B;">' + content + '</p>';
  const linkLine = (url) => url
    ? '<p style="margin:12px 0 0;font-family:' + FONT + ';font-size:12px;line-height:1.55;color:#5A6B63;word-break:normal;overflow-wrap:normal;text-align:center;"><a href="' + esc(url) + '" style="color:#5A6B63;text-decoration:underline;text-decoration-color:#D5D1C9;">' + breakUrl(url) + '</a></p>'
    : '';

  const addressBlock = address
    ? '<tr><td style="padding:0 0 16px;">' + section('Dirección', body('Tu dirección quedó como ' + esc(address) + '.')) + '</td></tr>'
    : '';

  const html = '<!doctype html><html lang="es-MX"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="color-scheme" content="light only">'
    + '<meta name="supported-color-schemes" content="light only">'
    + '<title>' + esc(subject) + '</title>'
    + '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">'
    + '<style>:root{color-scheme:light only}@media only screen and (max-width:480px){.shell{width:100%!important}.px{padding-left:24px!important;padding-right:24px!important}}a{color:#5A6B63}</style>'
    + (opts.extraHead || '')
    + '</head><body style="margin:0;padding:0;background:#F9F9F7;-webkit-text-size-adjust:100%;">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F9F9F7;">Tu cuenta, la liga de tu agenda y la liga para tus clientes. La contraseña no viene en este correo.</div>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F9F9F7" style="background:#F9F9F7;margin:0;padding:0;">'
    + '<tr><td align="center" style="padding:28px 14px 20px;">'
    + '<table role="presentation" class="shell" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#FFFFFF" style="width:100%;max-width:520px;background:#FFFFFF;border:1px solid #EAE7E1;border-radius:16px;">'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:30px 32px 22px;background:#FFFFFF;border-radius:16px 16px 0 0;">'
    + img(asset(base, 'logo-temporu-email.png'), 'Temporu', 132, 41)
    + '</td></tr>'
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:0 32px;background:#FFFFFF;"><div style="height:1px;line-height:1px;font-size:0;background:#EAE7E1;">&nbsp;</div></td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:28px 32px 0;background:#FFFFFF;">'
    + img(asset(base, 'mascota-avisos-email.png'), giro.midAlt, 100, 102)
    + '</td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:22px 32px 0;background:#FFFFFF;">'
    + '<p style="margin:0 0 8px;font-family:' + FONT + ';font-size:11px;line-height:1.4;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#B08948;">' + esc(giro.label) + '</p>'
    + '<h1 style="margin:0;font-family:' + FONT + ';font-size:23px;line-height:1.28;font-weight:600;letter-spacing:-0.02em;color:#162A22;">' + esc(subject) + '</h1>'
    + '</td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:12px 36px 0;background:#FFFFFF;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:15px;line-height:1.6;color:#33413B;">Hola. ' + esc(lead) + ' Esta es tu cuenta y desde aquí la vas a abrir.</p>'
    + '</td></tr>'
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:26px 32px 0;background:#FFFFFF;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #EAE7E1;border-radius:12px;"><tr><td style="padding:18px 18px 16px;">'
    + section('Tu cuenta', '<p style="margin:0;font-family:' + FONT + ';font-size:16px;line-height:1.4;font-weight:600;color:#1B4332;">' + esc(email) + '</p>'
      + (plan ? '<p style="margin:6px 0 0;font-family:' + FONT + ';font-size:14px;line-height:1.5;color:#33413B;">Plan: ' + esc(plan) + '</p>' : '')
      + '<p style="margin:8px 0 0;font-family:' + FONT + ';font-size:13px;line-height:1.55;color:#6E7470;">La contraseña no va en este correo. Si aún no la creaste, abre el otro correo de Temporu y elígela en tu teléfono.</p>')
    + '</td></tr></table></td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:26px 32px 0;background:#FFFFFF;">'
    + section('Tu agenda', '<p style="margin:0 0 14px;font-family:' + FONT + ';font-size:15px;line-height:1.6;color:#33413B;">Esta es tu liga de administrador. Entra con tu correo y la contraseña que creaste en tu teléfono.</p>'
      + button(ownerUrl, 'Abrir mi agenda', false)
      + linkLine(ownerUrl))
    + '</td></tr>'
    + rule
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:22px 32px 0;background:#FFFFFF;">'
    + section('Para tus clientes', '<p style="margin:0 0 14px;font-family:' + FONT + ';font-size:15px;line-height:1.6;color:#33413B;">Esta es la liga que compartes para que agenden. Ellos no crean cuenta ni dejan tarjeta.</p>'
      + button(bookUrl, 'Liga para clientes', true)
      + linkLine(bookUrl))
    + '</td></tr>'
    + rule
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:22px 32px 4px;background:#FFFFFF;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">'
    + addressBlock
    + '<tr><td style="padding:0 0 16px;">' + section('Equipo', body(esc(staffLine))) + '</td></tr>'
    + '<tr><td style="padding:0 0 18px;">' + section('Horario', body(esc(hours))) + '</td></tr>'
    + (shown.length
      ? '<tr><td>' + section('Servicios', '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">' + serviceRows + '</table>' + more) + '</td></tr>'
      : '')
    + '</table></td></tr>'
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:22px 32px 30px;background:#FFFFFF;border-radius:0 0 16px 16px;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F9F9F7" style="background:#F9F9F7;border-radius:12px;"><tr><td style="padding:16px 18px;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:14px;line-height:1.6;color:#33413B;">Todo esto lo puedes editar después desde tu agenda: el nombre, el horario, los servicios, el equipo, el color y el logo.</p>'
    + '</td></tr></table></td></tr>'
    + '</table>'
    + footer()
    + '</td></tr></table></body></html>';

  const text = [
    subject,
    '',
    'Hola.',
    lead + ' Esta es tu cuenta y desde aquí la vas a abrir.',
    '',
    'Tu cuenta',
    email,
    plan ? 'Plan: ' + plan : null,
    'La contraseña no va en este correo. Si aún no la creaste, ábrela en tu teléfono con el otro correo de Temporu.',
    '',
    'Tu agenda',
    'Esta es tu liga de administrador. Entra con tu correo y la contraseña que creaste en tu teléfono.',
    ownerUrl,
    '',
    'Para tus clientes',
    'Esta es la liga que compartes para que agenden. Ellos no crean cuenta ni dejan tarjeta.',
    bookUrl,
    address ? '' : null,
    address ? 'Dirección' : null,
    address ? 'Tu dirección quedó como ' + address + '.' : null,
    '',
    'Equipo',
    staffLine,
    '',
    'Horario',
    hours,
    shown.length ? '' : null,
    shown.length ? 'Servicios' : null,
  ].concat(shown.map((s) => '- ' + String(s.name).trim() + ' · ' + durTxt(s.durationMin != null ? s.durationMin : s.duration_min) + ' · ' + money(s.price != null ? s.price : s.price_mxn)))
    .concat([
      extra > 0 ? 'Y ' + extra + ' más, en la agenda.' : null,
      '',
      'Todo esto lo puedes editar después desde tu agenda: el nombre, el horario, los servicios, el equipo, el color y el logo.',
      '',
      'Hecho con Temporu',
    ])
    .filter((line) => line != null)
    .join('\n');

  assertClean(html, text, secrets);
  return { subject, html, text, giroId: GIROS[raw.giroId] ? raw.giroId : 'general' };
}

function section(label, inner) {
  return '<p style="margin:0 0 6px;font-family:' + FONT + ';font-size:11px;line-height:1.4;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#8A8478;">' + esc(label) + '</p>' + inner;
}
