/** Pedazos de HTML que comparten el alta y los ajustes. */

import { ic } from './icons.js?v=9435651878';
import { esc, timeOptions } from './util.js?v=4eeeb7f0e3';

function sel(id, value) {
  return '<div class="inp"><select id="' + id + '">' + timeOptions(value, 7 * 60, 22 * 60, 30) + '</select></div>';
}

export function hoursEditor(days) {
  const wd = days.find((d) => d.dow === 1) || { open: '10:00', close: '20:00' };
  const sa = days.find((d) => d.dow === 6) || { open: '10:00', close: '20:00', closed: false };
  const su = days.find((d) => d.dow === 0) || { open: '10:00', close: '15:00', closed: false };
  return ''
    + '<div class="hcard"><div class="hh">Lunes a viernes</div><div class="f2">'
    + '<div class="f"><label for="wd-open">Abre</label>' + sel('wd-open', wd.open) + '</div>'
    + '<div class="f"><label for="wd-close">Cierra</label>' + sel('wd-close', wd.close) + '</div>'
    + '</div></div>'
    + dayCard('sa', 'Sábado', sa)
    + dayCard('su', 'Domingo', su);
}

function dayCard(prefix, title, day) {
  return ''
    + '<div class="hcard"><div class="hh">' + title
    + '<label class="tg"><input type="checkbox" id="' + prefix + '-on"' + (day.closed ? '' : ' checked') + '>'
    + '<span></span><em>' + (day.closed ? 'Cerrado' : 'Abierto') + '</em></label></div>'
    + '<div class="f2' + (day.closed ? ' dim' : '') + '" id="' + prefix + '-times">'
    + '<div class="f"><label for="' + prefix + '-open">Abre</label>' + sel(prefix + '-open', day.open) + '</div>'
    + '<div class="f"><label for="' + prefix + '-close">Cierra</label>' + sel(prefix + '-close', day.close) + '</div>'
    + '</div></div>';
}

export function readHours(days) {
  const g = (id) => document.getElementById(id);
  if (!g('wd-open')) return days;
  const wd = { open: g('wd-open').value, close: g('wd-close').value };
  const sa = { open: g('sa-open').value, close: g('sa-close').value, closed: !g('sa-on').checked };
  const su = { open: g('su-open').value, close: g('su-close').value, closed: !g('su-on').checked };
  const out = [];
  for (let dow = 0; dow < 7; dow++) {
    if (dow === 0) out.push({ dow, open: su.open, close: su.close, closed: su.closed });
    else if (dow === 6) out.push({ dow, open: sa.open, close: sa.close, closed: sa.closed });
    else out.push({ dow, open: wd.open, close: wd.close, closed: false });
  }
  return out;
}

export function hoursError(days) {
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    if (d.closed) continue;
    const open = d.open.split(':').map(Number);
    const close = d.close.split(':').map(Number);
    const span = (close[0] * 60 + close[1]) - (open[0] * 60 + open[1]);
    if (span < 60) return 'Revisa el horario: la hora de cierre tiene que quedar después de la de apertura, con al menos una hora de diferencia.';
  }
  return '';
}

export function toggleDay(input) {
  const card = input.closest('.hcard');
  if (!card) return;
  const times = card.querySelector('.f2');
  const em = input.parentNode.querySelector('em');
  if (times) times.classList.toggle('dim', !input.checked);
  if (em) em.textContent = input.checked ? 'Abierto' : 'Cerrado';
}

export function personRow(name, role) {
  return '<div class="row" data-person><div class="ibox">' + ic('user', 18) + '</div><div class="t"><input data-f="name" value="'
    + esc(name) + '" placeholder="Nombre" maxlength="40" aria-label="Nombre" style="width:100%;border:0;outline:0;font-size:16px;background:transparent">'
    + '<div class="d">' + esc(role) + '</div></div>'
    + '<button type="button" class="xbtn" data-rm-person aria-label="Quitar">' + ic('x', 16) + '</button></div>';
}

export function durOptions(selected) {
  const durs = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 75, 90, 105, 120, 150, 180];
  return durs.map((d) => '<option value="' + d + '"' + (Number(selected) === d ? ' selected' : '') + '>' + (d < 60 ? d + ' min' : (Math.floor(d / 60) + ' h' + (d % 60 ? ' ' + (d % 60) + ' min' : ''))) + '</option>').join('');
}

export function catOptions(cats, selected) {
  const list = cats.slice();
  if (selected && list.indexOf(selected) < 0) list.push(selected);
  return list.map((c) => '<option value="' + esc(c) + '"' + (c === selected ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
}

export function normColor(c) {
  let s = String(c || '').trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return s;
}

export function colorIsCustom(value, presets) {
  const current = normColor(value);
  return !(presets || []).some((p) => normColor(p) === current);
}

/** Círculo arcoíris. El input nativo queda invisible para que Safari no lo aplaste. */
export function colorPickerHtml(id, value, presets, disabled) {
  const current = normColor(value);
  const safe = /^#[0-9a-f]{6}$/.test(current) ? current : '#1b2a4a';
  const custom = colorIsCustom(safe, presets);
  return '<label class="swatch colorpick' + (custom ? ' on' : '') + '" data-testid="color-any">'
    + '<input type="color" id="' + id + '" value="' + safe + '" aria-label="Elegir cualquier color"' + (disabled ? ' disabled' : '') + '>'
    + '<span class="colorpick-plus">' + ic('plus', 14) + '</span>'
    + '<span class="colorpick-dot" style="background:' + safe + '"></span>'
    + '</label>';
}

export function syncColorPicker(input, presets) {
  const label = input && input.closest ? input.closest('.colorpick') : null;
  if (!label) return;
  const custom = colorIsCustom(input.value, presets);
  label.classList.toggle('on', custom);
  const dot = label.querySelector('.colorpick-dot');
  const hex = normColor(input.value);
  if (dot && /^#[0-9a-f]{6}$/.test(hex)) dot.style.background = hex;
}
