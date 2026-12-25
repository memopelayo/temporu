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
  if (id === 'barberia') return 'Equipo';
  if (id === 'pro') return 'Pro';
  return '';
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
    + '<a href="' + esc(href) + '" style="display:block;padding:16px 18px;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:16px;font-weight:700;line-height:1.2;color:#ffffff;text-decoration:none;">'
    + esc(label) + '</a></td></tr></table>';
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
    + '<td style="padding:10px 0;border-bottom:1px solid #E6E4DF;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:15px;color:#162A22;">' + esc(s.name) + '</td>'
    + '<td style="padding:10px 0 10px 12px;border-bottom:1px solid #E6E4DF;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:13px;color:#5A5E5B;text-align:right;white-space:nowrap;">'
    + esc(durTxt(s.durationMin != null ? s.durationMin : s.duration_min)) + ' · ' + esc(money(s.price != null ? s.price : s.price_mxn))
    + '</td></tr>').join('');
  const more = extra > 0
    ? '<p style="margin:10px 0 0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:13px;line-height:1.45;color:#5A5E5B;">Y ' + extra + ' más, en la agenda.</p>'
    : '';

  const addressBlock = address
    ? section('Dirección', '<p style="margin:0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:16px;line-height:1.45;color:#162A22;">Tu dirección quedó como ' + esc(address) + '.</p>')
    : '';

  const html = '<!doctype html><html lang="es-MX"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="color-scheme" content="light">'
    + '<title>' + esc(subject) + '</title>'
    + '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,500&display=swap" rel="stylesheet">'
    + '<style>@media only screen and (max-width:480px){.shell{width:100%!important}.px{padding-left:16px!important;padding-right:16px!important}.h1{font-size:26px!important}}</style>'
    + (opts.extraHead || '')
    + '</head><body style="margin:0;padding:0;background:#F9F9F7;">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Tu cuenta, la liga de tu agenda y la liga para tus clientes. La contraseña no viene en este correo.</div>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#F9F9F7;margin:0;padding:0;">'
    + '<tr><td align="center" style="padding:20px 12px;">'
    + '<table role="presentation" class="shell" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:28px;overflow:hidden;border:1px solid #E6E4DF;">'
    + '<tr><td class="px" style="background:#1B4332;padding:26px 24px 8px;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>'
    + '<td style="vertical-align:middle;">'
    + '<p style="margin:0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#D4AF6A;">Temporu · ' + esc(giro.label) + '</p>'
    + '<h1 class="h1" style="margin:10px 0 0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:28px;line-height:1.15;font-weight:500;color:#ffffff;">' + esc(name) + '</h1>'
    + '</td>'
    + '<td width="56" style="vertical-align:top;text-align:right;">'
    + img(asset(base, 'app-icon-temporu-192.png'), 'Temporu', 48)
    + '</td></tr></table>'
    + '<p style="margin:14px 0 0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:16px;line-height:1.5;color:#E4EFE8;">' + esc(lead) + '</p>'
    + '</td></tr>'
    + '<tr><td style="background:#1B4332;padding:8px 24px 0;"><div style="height:4px;background:#D4AF6A;border-radius:99px;line-height:4px;font-size:0;">&nbsp;</div></td></tr>'
    + '<tr><td align="center" style="background:#F9F9F7;padding:16px 24px 6px;">'
    + img(asset(base, giro.hero), giro.heroAlt, 148)
    + '</td></tr>'
    + '<tr><td class="px" style="padding:8px 24px 8px;">'
    + '<p style="margin:0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:16px;line-height:1.55;color:#162A22;">Hola. ' + esc(lead) + ' Esta es tu cuenta y desde aquí la vas a abrir.</p>'
    + '</td></tr>'
    + '<tr><td class="px" style="padding:8px 24px 28px;">'
    + section('Tu cuenta', '<p style="margin:0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:18px;line-height:1.4;font-weight:600;color:#1B4332;">' + esc(email) + '</p>'
      + (plan ? '<p style="margin:8px 0 0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:15px;line-height:1.45;color:#162A22;">Plan: ' + esc(plan) + '</p>' : '')
      + '<p style="margin:8px 0 0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:14px;line-height:1.5;color:#5A5E5B;">La contraseña no va en este correo. Es la que creaste en tu teléfono.</p>')
    + section('Tu agenda', '<p style="margin:0 0 12px;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:15px;line-height:1.5;color:#162A22;">Esta es tu liga de administrador. Entra con tu correo y la contraseña que creaste.</p>'
      + button(ownerUrl, 'Abrir mi agenda', '#1B4332')
      + '<p style="margin:0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:13px;line-height:1.45;color:#5A5E5B;word-break:break-all;">' + esc(ownerUrl) + '</p>')
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;"><tr>'
    + '<td width="104" style="vertical-align:middle;padding-right:8px;">' + img(asset(base, giro.mid), giro.midAlt, 96) + '</td>'
    + '<td style="vertical-align:middle;">'
    + '<p style="margin:0 0 6px;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#D4AF6A;">Para tus clientes</p>'
    + '<p style="margin:0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:15px;line-height:1.45;color:#162A22;">Esta es la liga que compartes para que agenden. Ellos no crean cuenta ni dejan tarjeta.</p>'
    + '</td></tr></table>'
    + button(bookUrl, 'Liga para clientes', '#E07A5F')
    + '<p style="margin:0 0 18px;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:13px;line-height:1.45;color:#5A5E5B;word-break:break-all;">' + esc(bookUrl) + '</p>'
    + addressBlock
    + section('Equipo', '<p style="margin:0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:16px;line-height:1.5;color:#162A22;">' + esc(staffLine) + '</p>')
    + section('Horario', '<p style="margin:0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:16px;line-height:1.5;color:#162A22;">' + esc(hours) + '</p>')
    + (shown.length
      ? section('Servicios', '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">' + serviceRows + '</table>' + more)
      : '')
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:8px;background:#F4EFE6;border-radius:18px;"><tr>'
    + '<td width="88" style="vertical-align:middle;padding:14px 0 14px 14px;">' + img(asset(base, giro.foot), 'Mascota de Temporu', 72) + '</td>'
    + '<td style="vertical-align:middle;padding:14px 16px;">'
    + '<p style="margin:0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:15px;line-height:1.5;color:#1B4332;">Todo esto lo puedes editar después desde tu agenda: el nombre, el horario, los servicios, el equipo, el color y el logo.</p>'
    + '</td></tr></table>'
    + '</td></tr>'
    + '<tr><td align="center" class="px" style="padding:8px 24px 28px;background:#F9F9F7;">'
    + img(asset(base, 'logo-temporu-verde.webp'), 'Temporu', 120)
    + '<p style="margin:8px 0 0;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:12px;color:#8E928F;">Hecho con Temporu</p>'
    + '</td></tr>'
    + '</table></td></tr></table></body></html>';

  const text = [
    subject,
    '',
    'Hola.',
    lead + ' Esta es tu cuenta y desde aquí la vas a abrir.',
    '',
    'Tu cuenta',
    email,
    plan ? 'Plan: ' + plan : null,
    'La contraseña no va en este correo. Es la que creaste en tu teléfono.',
    '',
    'Tu agenda',
    'Esta es tu liga de administrador. Entra con tu correo y la contraseña que creaste.',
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
  return '<p style="margin:18px 0 6px;font-family:\'Plus Jakarta Sans\',\'Segoe UI\',sans-serif;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#D4AF6A;">' + esc(label) + '</p>' + inner;
}
