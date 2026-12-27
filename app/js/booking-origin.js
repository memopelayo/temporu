// One universal booking URL. Only derive a coarse category from the browser-provided referrer.
// No raw URL, query, IP, user-agent, cookies or attribution identifiers are stored or sent.
const categories=['whatsapp','instagram','facebook','messenger','google','unknown'];
export const normalizeBookingOrigin=value=>categories.includes(value)?value:'unknown';
const within=(host,domain)=>host===domain||host.endsWith('.'+domain);
export function detectBookingOrigin(referrer) {
  if(typeof referrer!=='string'||!referrer)return 'unknown';
  try {
    const u=new URL(referrer);
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return 'unknown';
    const h=u.hostname.toLowerCase().replace(/\.$/,'');
    if(['whatsapp.com','wa.me'].some(d=>within(h,d)))return 'whatsapp';
    if(within(h,'instagram.com'))return 'instagram';
    if(['messenger.com','m.me'].some(d=>within(h,d)))return 'messenger';
    if(['facebook.com','fb.com','fb.me'].some(d=>within(h,d)))return 'facebook';
    // Explicit domains, not arbitrary google.* or substring matches. Maps vs Search cannot be reliably distinguished.
    if(['google.com','google.com.mx','google.mx','maps.app.goo.gl'].some(d=>within(h,d)))return 'google';
  }catch{}
  return 'unknown';
}
export function bookingOriginLabel(value) {
  switch(normalizeBookingOrigin(value)){
    case 'whatsapp':return 'WhatsApp';
    case 'instagram':return 'Instagram';
    case 'facebook':return 'Facebook';
    case 'messenger':return 'Facebook Messenger';
    case 'google':return 'Google';
    default:return 'Origen no identificado';
  }
}
export function appointmentOriginLabel(source, origin) {
  if (source === 'sincita') return 'Sin cita';
  if (source !== 'linea') return '';
  const label = bookingOriginLabel(origin);
  return label === 'Origen no identificado' ? 'Cita web' : 'Cita web · ' + label;
}
export const ORIGIN_DISCLOSURE='Temporu identifica automáticamente la procedencia de las reservas cuando el navegador comparte esa información. Algunas aplicaciones no lo permiten; esos orígenes quedan como no identificados. No representa una medición exacta.';
