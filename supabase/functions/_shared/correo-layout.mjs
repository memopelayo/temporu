/**
 * Piezas comunes de los correos transaccionales de Temporu.
 * Tablas y estilos en línea, para que se vean bien en el teléfono.
 * Los íconos son PNG de línea delgada: Gmail iOS elimina el SVG en línea.
 */

export const FONT = '\'Plus Jakarta Sans\',-apple-system,BlinkMacSystemFont,\'Segoe UI\',sans-serif';
export const BG = '#F9F9F7';
export const CARD = '#FFFFFF';
export const TINT = '#F5F3EC';
export const BORDER = '#E5E2D9';
export const FOREST = '#1B4332';
export const INK = '#162A22';
export const BODY = '#33413B';
export const MUTED = '#6E7470';
export const BRASS = '#B08948';
export const CORAL = '#E07A5F';
export const SHADOW = '0 10px 24px rgba(27,67,50,0.06)';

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

export function icon(base, name, alt) {
  return '<img src="' + esc(asset(base, 'mail-ico-' + name + '.png')) + '" alt="' + esc(alt || '')
    + '" width="16" height="16" style="width:16px;height:16px;display:inline-block;border:0;vertical-align:middle;">';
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
    : '<td align="center" bgcolor="#1B4332" style="background:#1B4332;background-image:linear-gradient(180deg,#1F4E3B 0%,#163829 100%);border-radius:12px;">';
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

export function sectionLabel(label, iconHtml) {
  return '<p style="margin:0 0 8px;font-family:' + FONT
    + ';font-size:11px;line-height:1.4;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:'
    + BRASS + ';">' + (iconHtml ? iconHtml + '&nbsp;&nbsp;' : '') + esc(label) + '</p>';
}

export function copyLink(url) {
  if (!url) return '';
  return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:14px 0 0;">'
    + '<tr><td align="center" bgcolor="#FFFFFF" style="background:#FFFFFF;border:1px solid ' + BORDER
    + ';border-radius:999px;padding:10px 14px;">'
    + '<p style="margin:0;font-family:' + FONT
    + ';font-size:13px;line-height:1.5;color:' + FOREST
    + ';word-break:normal;overflow-wrap:break-word;-webkit-user-select:all;user-select:all;">'
    + '<a href="' + esc(url) + '" style="color:' + FOREST + ';text-decoration:none;">' + wrapUrl(url) + '</a>'
    + '</p></td></tr></table>';
}

export function noteBox(text, iconHtml) {
  return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="' + TINT
    + '" style="background:' + TINT + ';border:1px solid ' + BORDER + ';border-radius:14px;">'
    + '<tr><td style="padding:16px 18px;">'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:14px;line-height:1.6;color:' + BODY + ';">'
    + (iconHtml ? iconHtml + '&nbsp;&nbsp;' : '') + text + '</p>'
    + '</td></tr></table>';
}

export function fadeRule(base) {
  return '<img src="' + esc(asset(base, 'mail-divider.png')) + '" alt="" width="280" height="2" '
    + 'style="width:100%;max-width:280px;height:2px;display:block;border:0;margin:0 auto;'
    + 'background:linear-gradient(90deg,rgba(212,175,106,0) 0%,rgba(212,175,106,0.55) 50%,rgba(212,175,106,0) 100%);">';
}

export function rule(base) {
  return '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:22px 28px 0;background:#FFFFFF;">'
    + fadeRule(base) + '</td></tr>';
}

export function tintCard(inner, featured) {
  const bg = featured
    ? 'background:#F6F4ED;background-image:linear-gradient(180deg,#F6F4ED 0%,#FFFFFF 100%);'
    : 'background:' + TINT + ';';
  return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="' + (featured ? '#F6F4ED' : TINT)
    + '" style="' + bg + 'border:1px solid ' + BORDER + ';border-radius:16px;box-shadow:' + SHADOW + ';">'
    + '<tr><td style="padding:18px 16px 16px;">' + inner + '</td></tr></table>';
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
    + '" style="width:100%;max-width:520px;background:' + CARD + ';border:1px solid ' + BORDER
    + ';border-radius:18px;box-shadow:' + SHADOW + ';">'
    + inner
    + '</table>'
    + footer()
    + '</td></tr></table></body></html>';
}

export function headerBlock({ logoSrc, mascotSrc, mascotAlt, kicker, title, lead, base }) {
  return '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:28px 28px 16px;background:#FFFFFF;border-radius:18px 18px 0 0;">'
    + img(logoSrc, 'Temporu', 124, 38)
    + '</td></tr>'
    + '<tr><td class="px" align="center" bgcolor="#FFFFFF" style="padding:0 28px;background:#FFFFFF;">'
    + fadeRule(base) + '</td></tr>'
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

export function detailRow(iconHtml, label, value, last) {
  if (!value) return '';
  return '<tr><td style="padding:13px 0;' + (last ? '' : 'border-bottom:1px solid ' + BORDER + ';') + '">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>'
    + '<td width="22" valign="top" style="padding:2px 8px 0 0;">' + iconHtml + '</td>'
    + '<td valign="top">'
    + '<p style="margin:0 0 2px;font-family:' + FONT + ';font-size:12px;line-height:1.4;color:' + MUTED + ';">' + label + '</p>'
    + '<p style="margin:0;font-family:' + FONT + ';font-size:15px;line-height:1.45;font-weight:500;color:' + INK + ';">' + value + '</p>'
    + '</td></tr></table></td></tr>';
}
