/**
 * Piezas comunes de los correos transaccionales de Temporu.
 * Tablas y estilos en línea, para que se vean bien en el teléfono.
 */

export const FONT = '\'Plus Jakarta Sans\',-apple-system,BlinkMacSystemFont,\'Segoe UI\',sans-serif';
export const BG = '#F9F9F7';
export const CARD = '#FFFFFF';
export const BORDER = '#E6E4DD';
export const FOREST = '#1B4332';
export const INK = '#162A22';
export const BODY = '#33413B';
export const MUTED = '#6E7470';
export const BRASS = '#B08948';
export const CORAL = '#E07A5F';

export function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export function asset(base, file) {
  return String(base || 'https://temporu.com/app/assets/brand').replace(/\/$/, '') + '/' + file;
}

export function img(src, alt, width, height) {
  return '<img src="' + esc(src) + '" alt="' + esc(alt) + '" width="' + width + '" height="' + height
    + '" bgcolor="#FFFFFF" style="width:' + width + 'px;height:auto;display:block;border:0;margin:0 auto;background:#FFFFFF;">';
}

export function prettyUrl(url) {
  return String(url || '').replace(/^https:\/\//, '');
}

export function wrapUrl(url) {
  return esc(prettyUrl(url)).replace(/([/?=&])/g, '$1<wbr>');
}

export function button(href, label, outline) {
  const cell = outline
    ? '<td align="center" bgcolor="#FFFFFF" style="background:#FFFFFF;border:1.5px solid #1B4332;border-radius:12px;">'
    : '<td align="center" bgcolor="#1B4332" style="background:#1B4332;border-radius:12px;">';
  const color = outline ? '#1B4332' : '#FFFFFF';
  return '<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto;"><tr>'
    + cell
    + '<a href="' + esc(href) + '" style="display:inline-block;padding:13px 22px;font-family:' + FONT
    + ';font-size:15px;line-height:1.2;font-weight:600;color:' + color
    + ';text-decoration:none;border-radius:12px;">'
    + esc(label) + '</a></td></tr></table>';
}

export function eyebrow(label) {
  return '<p style="margin:0 0 8px;font-family:' + FONT
    + ';font-size:11px;line-height:1.4;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:'
    + BRASS + ';">' + esc(label) + '</p>';
}

export function sectionLabel(label) {
  return '<p style="margin:0 0 8px;font-family:' + FONT
    + ';font-size:11px;line-height:1.4;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:'
    + BRASS + ';">' + esc(label) + '</p>';
}

export function copyLink(url) {
  if (!url) return '';
  return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:14px 0 0;">'
    + '<tr><td align="center" bgcolor="#F9F9F7" style="background:#F9F9F7;border:1px solid ' + BORDER
    + ';border-radius:10px;padding:10px 12px;">'
    + '<p style="margin:0;font-family:' + FONT
    + ';font-size:13px;line-height:1.5;color:' + FOREST
    + ';word-break:normal;overflow-wrap:break-word;-webkit-user-select:all;user-select:all;">'
    + '<a href="' + esc(url) + '" style="color:' + FOREST + ';text-decoration:none;">' + wrapUrl(url) + '</a>'
    + '</p></td></tr></table>';
}

export function noteBox(text) {
  return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F9F9F7" style="background:#F9F9F7;border-radius:12px;">'
    + '<tr><td style="padding:16px 18px;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:14px;line-height:1.6;color:' + BODY + ';">' + text + '</p>'
    + '</td></tr></table>';
}

export function rule() {
  return '<tr><td class="px" bgcolor="#FFFFFF" style="padding:22px 28px 0;background:#FFFFFF;">'
    + '<div style="height:1px;line-height:1px;font-size:0;background:' + BORDER + ';">&nbsp;</div></td></tr>';
}

export function footer() {
  return '<table role="presentation" class="shell" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:520px;">'
    + '<tr><td align="center" style="padding:22px 16px 8px;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:12px;line-height:1.5;letter-spacing:0.01em;color:#8A8F8B;">Temporu · Agenda para negocios</p>'
    + '<p style="margin:3px 0 0;font-family:' + FONT + ';font-size:12px;line-height:1.5;color:#8A8F8B;"><a href="mailto:hola@temporu.com" style="color:#8A8F8B;text-decoration:none;">hola@temporu.com</a></p>'
    + '</td></tr></table>';
}

export function wrapEmail({ subject, preheader, inner, extraHead }) {
  return '<!doctype html><html lang="es-MX"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="color-scheme" content="light only">'
    + '<meta name="supported-color-schemes" content="light only">'
    + '<title>' + esc(subject) + '</title>'
    + '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,500&display=swap" rel="stylesheet">'
    + '<style>:root{color-scheme:light only}@media only screen and (max-width:480px){.shell{width:100%!important}.px{padding-left:22px!important;padding-right:22px!important}}a{color:#1B4332}</style>'
    + (extraHead || '')
    + '</head><body style="margin:0;padding:0;background:' + BG + ';-webkit-text-size-adjust:100%;">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:' + BG + ';">' + esc(preheader) + '</div>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="' + BG + '" style="background:' + BG + ';margin:0;padding:0;">'
    + '<tr><td align="center" style="padding:24px 12px 20px;">'
    + '<table role="presentation" class="shell" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="' + CARD
    + '" style="width:100%;max-width:520px;background:' + CARD + ';border:1px solid ' + BORDER + ';border-radius:18px;">'
    + inner
    + '</table>'
    + footer()
    + '</td></tr></table></body></html>';
}

export function headerBlock({ logoSrc, mascotSrc, mascotAlt, kicker, title, lead }) {
  return '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:28px 28px 16px;background:#FFFFFF;border-radius:18px 18px 0 0;">'
    + img(logoSrc, 'Temporu', 124, 38)
    + '</td></tr>'
    + '<tr><td class="px" bgcolor="#FFFFFF" style="padding:0 28px;background:#FFFFFF;"><div style="height:1px;line-height:1px;font-size:0;background:' + BORDER + ';">&nbsp;</div></td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:22px 28px 0;background:#FFFFFF;">'
    + img(mascotSrc, mascotAlt, 88, 90)
    + '</td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:18px 28px 0;background:#FFFFFF;">'
    + eyebrow(kicker)
    + '<div style="width:28px;height:2px;line-height:2px;font-size:0;background:' + CORAL + ';margin:0 auto 12px;">&nbsp;</div>'
    + '<h1 style="margin:0;font-family:' + FONT + ';font-size:23px;line-height:1.28;font-weight:600;letter-spacing:-0.02em;color:' + INK + ';">' + esc(title) + '</h1>'
    + '</td></tr>'
    + (lead
      ? '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:12px 28px 0;background:#FFFFFF;">'
        + '<p style="margin:0;font-family:' + FONT + ';font-size:15px;line-height:1.6;color:' + BODY + ';">' + lead + '</p>'
        + '</td></tr>'
      : '');
}
