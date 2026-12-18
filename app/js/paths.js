/** Ligas que Temporu muestra y manda por WhatsApp.
 *  Siempre salen de temporu.com, aunque esta copia también se abra en otro host.
 *  La reserva va en reservar.html porque GitHub Pages no puede servir
 *  un slug arbitrario con respuesta 200. */

export const PUBLIC_ORIGIN = 'https://temporu.com';

export function clientBookUrl(slug) {
  return PUBLIC_ORIGIN + '/reservar.html?n=' + encodeURIComponent(slug || '');
}

export function clientCitaUrl(code) {
  return PUBLIC_ORIGIN + '/cita.html?codigo=' + encodeURIComponent(code || '');
}

export function ownerAgendaUrl(slug) {
  const q = slug ? ('?n=' + encodeURIComponent(slug)) : '';
  return PUBLIC_ORIGIN + '/app/' + q;
}

export function ownerAltaUrl() {
  return PUBLIC_ORIGIN + '/alta/';
}
