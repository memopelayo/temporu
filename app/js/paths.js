/** Ligas públicas de Temporu. El router limpio se habilita solo tras QA de Cloudflare. */
import {bookingPath,legacyBookingPath} from './booking-routes.js';

export const PUBLIC_ORIGIN = 'https://temporu.com';

// Keep false in this branch until the Worker route returns a verified HTTP 200.
export const CLEAN_BOOKING_URLS_ENABLED=false;
export function clientBookUrl(slug,{clean=CLEAN_BOOKING_URLS_ENABLED}={}) {
  const path=clean?bookingPath(slug):legacyBookingPath(slug);
  return PUBLIC_ORIGIN+(path??'/reservar.html');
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
