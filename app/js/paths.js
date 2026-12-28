/** Ligas públicas de Temporu. Producción emite /negocios/<slug> y conserva el fallback de reservar.html. */
import {bookingPath,legacyBookingPath} from './booking-routes.js?v=ee43d8176f';

export const PUBLIC_ORIGIN = 'https://temporu.com';

export const CLEAN_BOOKING_URLS_ENABLED=true;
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
