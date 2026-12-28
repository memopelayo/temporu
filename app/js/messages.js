/** Textos listos para wa.me. Un toque abre WhatsApp con el mensaje escrito. */

import { addDays, firstName, longDate, t12, todayISO } from './util.js?v=4eeeb7f0e3';

export function whenPhrase(dateISO, today) {
  today = today || todayISO();
  if (dateISO === today) return 'hoy ' + longDate(dateISO);
  if (dateISO === addDays(today, 1)) return 'mañana ' + longDate(dateISO);
  return 'el ' + longDate(dateISO);
}

export function msgConfirm(biz, appt, serviceName, staffName, manageUrl) {
  const who = firstName(appt.clientName);
  return 'Hola ' + who + ', tu cita en ' + biz.name + ' quedó apartada: '
    + serviceName + ' ' + whenPhrase(appt.date) + ' a las ' + t12(appt.start)
    + ' con ' + staffName + '.\n\nSi necesitas cambiarla o cancelarla: ' + manageUrl;
}

export function msgReminder(biz, appt, serviceName, staffName, manageUrl) {
  const who = firstName(appt.clientName);
  return 'Hola ' + who + ', te recordamos tu cita en ' + biz.name + ': '
    + serviceName + ' ' + whenPhrase(appt.date) + ' a las ' + t12(appt.start)
    + ' con ' + staffName + '.\n\n¿Nos confirmas? Responde 1 para confirmar.\nCambiar o cancelar: ' + manageUrl;
}

export function msgDue(biz, client, giro, bookUrl) {
  const who = firstName(client.name);
  return 'Hola ' + who + ', ¿cómo estás? Ya pasó un rato desde tu último '
    + giro.vocab.visitNoun + ' en ' + biz.name
    + '. ¿Te apartamos un lugar esta semana?\n\nAgenda aquí: ' + bookUrl;
}

export function msgShareOwner(biz, ownerUrl, bookUrl) {
  return 'Hola, ya quedó lista la agenda de ' + biz.name + '.\n\n'
    + 'Para ver tus citas entra aquí:\n' + ownerUrl + '\n\n'
    + 'Tus clientes agenden aquí:\n' + bookUrl;
}

export function msgShareClient(biz, bookUrl) {
  return 'Hola, ya puedes agendar en ' + biz.name + ' por aquí:\n' + bookUrl;
}

export function waHref(phone, text) {
  const d = String(phone || '').replace(/\D/g, '');
  const num = d.length === 10 ? '52' + d : (d.length > 10 ? d : '');
  const base = num ? 'https://wa.me/' + num : 'https://wa.me/';
  return base + '?text=' + encodeURIComponent(text || '');
}
