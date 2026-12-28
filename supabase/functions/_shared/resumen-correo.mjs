/**
 * Correo de resumen al terminar el alta.
 * Va al correo del cliente. No incluye la contraseña: solo existe
 * en la pantalla, el tiempo de crear la cuenta, y luego queda cifrada.
 */

import {
  BODY, BORDER, FONT, FOREST, INK, MUTED,
  asset, button, copyLink, esc, headerBlock, icon, noteBox, prettyUrl,
  rule, sectionLabel, tintCard, wrapEmail,
} from './correo-layout.mjs';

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
const DAY_LABELS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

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

function dayInfo(days, dow) {
  const list = Array.isArray(days) ? days : [];
  return list.find((d) => Number(d.dow) === dow) || { closed: true, open: '00:00', close: '00:00' };
}

function hoursLine(days) {
  const week = dayInfo(days, 1);
  if (week.closed) return 'El horario quedó por revisar en la agenda.';
  const bit = (dow, label) => {
    const day = dayInfo(days, dow);
    return day.closed ? label + ' cerrado' : label + ' ' + t12(day.open) + ' a ' + t12(day.close);
  };
  return 'Lun a vie ' + t12(week.open) + ' a ' + t12(week.close) + ' · ' + bit(6, 'sáb') + ' · ' + bit(0, 'dom');
}

function hoursTable(days) {
  const week = dayInfo(days, 1);
  if (week.closed) {
    return '<p style="margin:0;font-family:' + FONT + ';font-size:15px;line-height:1.55;color:' + BODY + ';">El horario quedó por revisar en la agenda.</p>';
  }
  const sameWeek = [2, 3, 4, 5].every((dow) => {
    const day = dayInfo(days, dow);
    return !!day.closed === !!week.closed && day.open === week.open && day.close === week.close;
  });
  const rows = [];
  if (sameWeek) {
    rows.push(['Lunes a viernes', week.closed ? 'Cerrado' : t12(week.open) + ' a ' + t12(week.close)]);
  } else {
    for (const dow of [1, 2, 3, 4, 5]) {
      const day = dayInfo(days, dow);
      rows.push([DAY_LABELS[dow], day.closed ? 'Cerrado' : t12(day.open) + ' a ' + t12(day.close)]);
    }
  }
  for (const dow of [6, 0]) {
    const day = dayInfo(days, dow);
    rows.push([DAY_LABELS[dow], day.closed ? 'Cerrado' : t12(day.open) + ' a ' + t12(day.close)]);
  }
  return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">'
    + rows.map((row, i) => '<tr>'
      + '<td style="padding:8px 0;' + (i === rows.length - 1 ? '' : 'border-bottom:1px solid ' + BORDER + ';')
      + 'font-family:' + FONT + ';font-size:14px;line-height:1.4;color:' + MUTED + ';">' + esc(row[0]) + '</td>'
      + '<td style="padding:8px 0;' + (i === rows.length - 1 ? '' : 'border-bottom:1px solid ' + BORDER + ';')
      + 'font-family:' + FONT + ';font-size:14px;line-height:1.4;font-weight:600;color:' + INK + ';text-align:right;">' + esc(row[1]) + '</td>'
      + '</tr>').join('')
    + '</table>';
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
  if (/^https:\/\/temporu-pro-test\.memopelayo\.workers\.dev\//.test(value)) return value;
  return '';
}

function planLabel(id) {
  if (id === 'solo') return 'Solo';
  if (id === 'barberia') return 'Team';
  if (id === 'pro') return 'Pro';
  return '';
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

function accessCard({ kicker, copy, href, cta, outline, iconHtml }) {
  if (!href) return '';
  return '<tr><td class="px" bgcolor="#FFFFFF" style="padding:22px 28px 0;background:#FFFFFF;">'
    + tintCard(
      sectionLabel(kicker, iconHtml)
      + '<p style="margin:0 0 16px;font-family:' + FONT + ';font-size:14px;line-height:1.55;color:' + BODY + ';">' + copy + '</p>'
      + button(href, cta, outline)
      + copyLink(href),
      true,
    )
    + '</td></tr>';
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

  const serviceRows = shown.map((s, i) => '<tr>'
    + '<td style="padding:10px 0;' + (i === shown.length - 1 && extra <= 0 ? '' : 'border-bottom:1px solid ' + BORDER + ';')
    + 'font-family:' + FONT + ';font-size:15px;line-height:1.4;color:' + INK + ';">' + esc(s.name) + '</td>'
    + '<td style="padding:10px 0 10px 12px;' + (i === shown.length - 1 && extra <= 0 ? '' : 'border-bottom:1px solid ' + BORDER + ';')
    + 'font-family:' + FONT + ';font-size:13px;line-height:1.4;color:' + MUTED + ';text-align:right;white-space:nowrap;">'
    + esc(durTxt(s.durationMin != null ? s.durationMin : s.duration_min)) + '</td>'
    + '<td style="padding:10px 0 10px 12px;' + (i === shown.length - 1 && extra <= 0 ? '' : 'border-bottom:1px solid ' + BORDER + ';')
    + 'font-family:' + FONT + ';font-size:14px;line-height:1.4;font-weight:600;color:' + FOREST + ';text-align:right;white-space:nowrap;">'
    + esc(money(s.price != null ? s.price : s.price_mxn))
    + '</td></tr>').join('');
  const more = extra > 0
    ? '<p style="margin:10px 0 0;font-family:' + FONT + ';font-size:13px;line-height:1.45;color:' + MUTED + ';">Y ' + extra + ' más, en la agenda.</p>'
    : '';

  const staffChips = '<p style="margin:0;font-family:' + FONT + ';font-size:15px;line-height:1.55;color:' + BODY + ';">' + esc(staffLine) + '</p>';

  const inner = headerBlock({
    logoSrc: asset(base, 'logo-temporu-email.png'),
    mascotSrc: asset(base, 'mascota-avisos-email.png'),
    mascotAlt: giro.midAlt,
    kicker: giro.label,
    title: subject,
    lead: 'Hola. ' + esc(lead) + ' Desde aquí abres tu panel y compartes la liga con tus clientes.',
    base,
  })
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:22px 28px 0;background:#FFFFFF;">'
    + tintCard(
      sectionLabel('Tu cuenta', icon(base, 'shield', ''))
      + '<p style="margin:0;font-family:' + FONT + ';font-size:16px;line-height:1.4;font-weight:600;color:' + FOREST + ';">' + esc(email) + '</p>'
      + (plan ? '<p style="margin:6px 0 0;font-family:' + FONT + ';font-size:14px;line-height:1.5;color:' + BODY + ';">Plan: ' + esc(plan) + '</p>' : '')
      + '<p style="margin:8px 0 0;font-family:' + FONT + ';font-size:13px;line-height:1.55;color:' + MUTED + ';">La contraseña no va en este correo. Si aún no la creaste, abre el otro correo de Temporu y elígela en tu teléfono.</p>',
    )
    + '</td></tr>'
    + accessCard({
      kicker: 'Tu panel de administración',
      copy: 'Entra con tu correo y la contraseña que creaste en tu teléfono.',
      href: ownerUrl,
      cta: 'Abrir mi agenda',
      outline: false,
      iconHtml: icon(base, 'calendar', ''),
    })
    + accessCard({
      kicker: 'Liga para compartir con tus clientes',
      copy: 'Compártela por WhatsApp o redes. Ellos no crean cuenta ni dejan tarjeta.',
      href: bookUrl,
      cta: 'Abrir liga de reservas',
      outline: true,
      iconHtml: icon(base, 'link', ''),
    })
    + rule(base)
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:22px 28px 4px;background:#FFFFFF;">'
    + tintCard(
      sectionLabel('Resumen del negocio')
      + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">'
      + (plan
        ? '<tr><td style="padding:0 0 14px;border-bottom:1px solid ' + BORDER + ';"><p style="margin:0 0 4px;font-family:' + FONT + ';font-size:12px;color:' + MUTED + ';">Plan</p>'
          + '<p style="margin:0;font-family:' + FONT + ';font-size:15px;font-weight:600;color:' + INK + ';">' + esc(plan) + '</p></td></tr>'
        : '')
      + (address
        ? '<tr><td style="padding:14px 0;border-bottom:1px solid ' + BORDER + ';"><p style="margin:0 0 4px;font-family:' + FONT + ';font-size:12px;color:' + MUTED + ';">' + icon(base, 'pin', '') + '&nbsp;&nbsp;Dirección</p>'
          + '<p style="margin:0;font-family:' + FONT + ';font-size:15px;line-height:1.5;color:' + BODY + ';">Tu dirección quedó como ' + esc(address) + '.</p></td></tr>'
        : '')
      + '<tr><td style="padding:14px 0;border-bottom:1px solid ' + BORDER + ';"><p style="margin:0 0 8px;font-family:' + FONT + ';font-size:12px;color:' + MUTED + ';">' + icon(base, 'clock', '') + '&nbsp;&nbsp;Horario</p>'
      + hoursTable(raw.hours) + '</td></tr>'
      + '<tr><td style="padding:14px 0;' + (shown.length ? 'border-bottom:1px solid ' + BORDER + ';' : '') + '"><p style="margin:0 0 4px;font-family:' + FONT + ';font-size:12px;color:' + MUTED + ';">' + icon(base, 'people', '') + '&nbsp;&nbsp;Equipo</p>'
      + staffChips + '</td></tr>'
      + (shown.length
        ? '<tr><td style="padding:14px 0 4px;"><p style="margin:0 0 6px;font-family:' + FONT + ';font-size:12px;color:' + MUTED + ';">' + icon(base, 'service', '') + '&nbsp;&nbsp;Servicios</p>'
          + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">' + serviceRows + '</table>' + more + '</td></tr>'
        : '')
      + '</table>',
    )
    + '</td></tr>'
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:18px 28px 28px;background:#FFFFFF;border-radius:0 0 18px 18px;">'
    + noteBox('Todo esto lo puedes editar después desde tu agenda: el nombre, el horario, los servicios, el equipo, el color y el logo. Por seguridad, nunca incluimos tu contraseña.', icon(base, 'shield', ''))
    + '</td></tr>';

  const html = wrapEmail({
    subject,
    preheader: 'Tu cuenta, la liga de tu agenda y la liga para tus clientes. La contraseña no viene en este correo.',
    inner,
    extraHead: opts.extraHead || '',
  });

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
    'Tu panel de administración',
    'Esta es tu liga de administrador. Entra con tu correo y la contraseña que creaste en tu teléfono.',
    ownerUrl,
    ownerUrl ? prettyUrl(ownerUrl) : null,
    '',
    'Liga para compartir con tus clientes',
    'Esta es la liga que compartes para que agenden. Ellos no crean cuenta ni dejan tarjeta.',
    bookUrl,
    bookUrl ? prettyUrl(bookUrl) : null,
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
      'Por seguridad, nunca incluimos tu contraseña.',
      '',
      'Hecho con Temporu',
    ])
    .filter((line) => line != null)
    .join('\n');

  assertClean(html, text, secrets);
  return { subject, html, text, giroId: GIROS[raw.giroId] ? raw.giroId : 'general' };
}