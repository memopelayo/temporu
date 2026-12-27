/** Fechas, dinero y texto. Sin zona UTC: el día es el del aparato. */

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/** Config de confianza: *así* se vuelve cursiva. El texto del usuario no pasa por aquí. */
export function rich(s) {
  return esc(s).replace(/\*([^*]+)\*/g, '<i>$1</i>');
}

export function digits(s) {
  return String(s || '').replace(/\D/g, '');
}

export function uid(prefix) {
  return (prefix ? prefix + '_' : '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

const CODE_ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^(?:[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$/;
export const REFERENCE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
// Private management credential; never display it as the short reference.
export function makeCode() {
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
}
export function makeReferenceCode() {
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(6)), b=>CODE_ALPH[b%CODE_ALPH.length]).join('');
}
export function appointmentReference(appt) {
  const ref=String(appt?.referenceCode||'').trim().toUpperCase();
  return REFERENCE_RE.test(ref)?ref:'';
}
export function codeOk(value) {
  return CODE_RE.test(String(value || '').trim().toUpperCase());
}

export function slugify(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
}

export function todayISO(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export function parseISO(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return todayISO(d);
}

export function diffDays(a, b) {
  return Math.round((parseISO(a) - parseISO(b)) / 86400000);
}

export const DOW_S = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const DOW_L = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MON_S = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function cap(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

export function longDate(iso) {
  const d = parseISO(iso);
  return DOW_L[d.getDay()] + ' ' + d.getDate() + ' de ' + MON[d.getMonth()];
}

export function shortDate(iso) {
  const d = parseISO(iso);
  return DOW_L[d.getDay()] + ' ' + d.getDate();
}

export function dayNum(iso) {
  return parseISO(iso).getDate();
}

export function dow(iso) {
  return parseISO(iso).getDay();
}

export function minutes(hhmm) {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function hhmm(total) {
  const m = ((total % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

/** La hora de fin sale siempre de la hora de inicio más la duración. */
export function addMinutes(start, dur) {
  return hhmm(minutes(start) + Number(dur || 0));
}

export function t12(t) {
  const m = minutes(t);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const ap = h >= 12 ? 'p.m.' : 'a.m.';
  let h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return h12 + ':' + String(mm).padStart(2, '0') + ' ' + ap;
}

export function durTxt(d) {
  d = Number(d) || 0;
  if (d < 60) return d + ' min';
  const h = Math.floor(d / 60);
  const m = d % 60;
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}

export function money(n) {
  return '$' + Math.round(Number(n) || 0).toLocaleString('es-MX');
}

export function firstName(n) {
  return String(n || '').trim().split(/\s+/)[0] || '';
}

export function initials(n) {
  const parts = String(n || '').trim().split(/\s+/).filter(Boolean);
  return (parts.map((w) => w.charAt(0)).join('').slice(0, 2) || '·').toUpperCase();
}

export function phoneOk(s) {
  return digits(s).length === 10;
}

export function phonePretty(s) {
  const d = digits(s).slice(0, 10);
  if (d.length !== 10) return String(s || '').trim();
  return d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6);
}

/** Semana que empieza en lunes. */
export function weekStart(iso) {
  const delta = (parseISO(iso).getDay() + 6) % 7;
  return addDays(iso, -delta);
}

export function rangesOverlap(s1, e1, s2, e2) {
  return minutes(s1) < minutes(e2) && minutes(s2) < minutes(e1);
}

export function qs(name) {
  return new URLSearchParams(location.search).get(name);
}

export const DURS = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 75, 90, 105, 120, 150, 180];

export function hoursFromGiro(giro) {
  const h = giro.defaultHours;
  const days = [];
  for (let dow = 0; dow < 7; dow++) {
    if (dow === 0) days.push({ dow, open: h.sunday.open, close: h.sunday.close, closed: !!h.sunday.closed });
    else if (dow === 6) days.push({ dow, open: h.saturday.open, close: h.saturday.close, closed: !!h.saturday.closed });
    else days.push({ dow, open: h.weekday.open, close: h.weekday.close, closed: false });
  }
  return days;
}

export function hoursSummary(days) {
  const wk = days.find((d) => d.dow === 1) || days[1];
  const sa = days.find((d) => d.dow === 6) || days[6];
  const su = days.find((d) => d.dow === 0) || days[0];
  const bit = (d, label) => (d.closed ? label + ' cerrado' : label + ' ' + t12(d.open) + ' a ' + t12(d.close));
  return 'Lun a vie ' + t12(wk.open) + ' a ' + t12(wk.close) + ' · ' + bit(sa, 'sáb') + ' · ' + bit(su, 'dom');
}

export function timeOptions(selected, fromMin, toMin, step) {
  let html = '';
  for (let m = fromMin; m <= toMin; m += (step || 30)) {
    const t = hhmm(m);
    html += '<option value="' + t + '"' + (t === selected ? ' selected' : '') + '>' + t12(t) + '</option>';
  }
  return html;
}

export function uniqueCode(existing) {
  const taken = new Set(existing || []);
  let code = makeCode();
  let guard = 0;
  while (taken.has(code) && guard < 20) {
    code = makeCode();
    guard++;
  }
  return code;
}
