import {nearStartText} from './team/agenda-editor.js?v=20261230f1';
import {appointmentTimeEnded} from './agenda-time.js?v=20261229c4';
// Absence return history release.
import {contactErrors,fieldFeedback,pendingButton} from './booking-feedback.js?v=11045699ca';
import {mountAbsenceOffer} from './absence-management.js?v=20261230f1';
/** Página para el cliente: reservar, y cambiar o cancelar con su liga. */
import { detectBookingOrigin } from './booking-origin.js?v=beee3d9696';
import { activeServices, activeStaff, assignStaff, canChange, daySchedule, durationFor, freeSlots, staffById } from './availability.js?v=20261230f1';
import { waHref } from './messages.js?v=5d6d731a5f';
import { showBlocked } from './auth.js?v=c3f9de5d18';
import { createData } from './data/index.js?v=20261230f1';
import { applyTheme, bindSheet, closeSheet, copyText, openSheet, toast } from './dom.js?v=dee1b89adc';
import { getGiro, hasModule } from './giros/index.js?v=3251423e05';
import { mascotHtml, sealHtml } from './brand.js?v=2357325906';
import { ic } from './icons.js?v=9435651878';
import {roleAvatar} from './team/role-avatar.js?v=c73b3ba3dc';
import { isReadOnly } from './plans.js?v=20261230e1';
import { clientCitaUrl } from './paths.js?v=e00f3d57f0';
import {bookingSlugFromLocation} from './booking-routes.js?v=acc9f5347f';
import {parseProBookingPath} from './booking-routes.js?v=acc9f5347f';
import { destroyMap, mountPlaceView, placeViewHtml } from './place.js?v=e7912d51dc';
import {
  addDays, addMinutes, cap, digits, DOW_S, dow, durTxt, esc, longDate, money, phoneOk, qs, t12, todayISO, uid, uniqueCode, makeReferenceCode, appointmentReference, codeOk,
} from './util.js?v=4eeeb7f0e3';

const data = createData();
const page = document.body.dataset.page;
const bookingOrigin=detectBookingOrigin(document.referrer);
let state = null;
let giro = null;
let book = null;
let found = null;
let changing = false;
let appointmentBusy = false;
let branchSelectorUrl = '';

// One in-flight mutation per page. Prevent a second tap from creating another
// booking (especially when "Quien esté libre" can choose a second professional).
async function appointmentAction(button, task) {
  if (appointmentBusy) return;
  appointmentBusy = true;
  const finish=pendingButton(button,button.hasAttribute('data-confirm')?'Confirmando cita…':button.hasAttribute('data-cancel-yes')?'Cancelando cita…':'Guardando cambio…');
  try { await task(); }
  catch (err) { toast(esc(err.message || 'No se confirmó el cambio. Revisa antes de repetir.')); }
  finally {
    appointmentBusy = false;
    finish();updatePublicValidation();
  }
}

function ro() { return isReadOnly(state.business, todayISO()); }
function v() { return giro.vocab; }

function citaUrl(code) {
  return clientCitaUrl(code);
}

function render(html) {
  destroyMap();
  document.getElementById('app').innerHTML = html;
  const scroll = document.querySelector('#app .scroll');
  if (scroll && !scroll.querySelector('.confirm-foot')) scroll.insertAdjacentHTML('beforeend', sealHtml());
  mountPlaceView();updatePublicValidation();
}

function missing(msg, extra='') {
  applyTheme(getGiro('barberia'), null);
  render('<div class="scroll"><div class="pad" style="padding-top:calc(48px + var(--sat))"><div class="eyebrow">Agenda</div>'
    + '<h1 class="h1" style="margin-top:8px">No encontramos esa página</h1><p class="sub">' + msg + '</p>'+extra+'</div></div>');
}

function changeBranchLink(){
  return branchSelectorUrl?'<a class="btn outline sm" data-testid="change-branch" href="'+esc(branchSelectorUrl)+'">'+ic('map-pin',16)+' Cambiar sucursal</a>':'';
}
function unavailable(){
  applyTheme(getGiro('barberia'),null);
  render('<div class="scroll"><div class="pad" style="padding-top:40px"><h1 class="h1">No pudimos abrir la agenda</h1><p class="sub">Revisa tu conexión e inténtalo de nuevo.</p><button type="button" class="btn primary" data-retry-public>Reintentar</button></div></div>');
}
function head(step) {
  const dots = [1, 2, 3].map((n) => '<i class="' + (n <= step ? 'on' : '') + '"></i>').join('');
  const back = '<button type="button" class="back" data-back aria-label="Atrás">' + ic('arrow-left', 18) + '</button>';
  return '<div class="flow-top">' + back + '<div class="brand">' + esc(state.business.name) + '</div><div class="steps">' + (step ? dots : '') + '</div></div>';
}

function mark(size) {
  const b = state.business;
  const s = size || 52;
  if (b.logoDataUrl) return '<div class="mark mark-hero" style="width:' + s + 'px;height:' + s + 'px"><img alt="" src="' + b.logoDataUrl + '"></div>';
  return '<div class="mark mark-hero" style="width:' + s + 'px;height:' + s + 'px;font-size:' + Math.round(s * 0.34) + 'px">' + esc((b.name || 'N').slice(0, 1).toUpperCase()) + '</div>';
}

function showErr(msg) {
  const el = document.getElementById('err');
  if (el) { el.hidden = false; el.textContent = msg; }
  else toast(esc(msg));
}

function svcName(id) {
  const s = (state.services || []).find((x) => x.id === id);
  return s ? s.name : '';
}

function liveStatus(now) {
  now = now || new Date();
  const sched = daySchedule(state.business, todayISO(now));
  if (sched.closed) return { open: false, text: 'Cerrado' };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  if (nowMin < sched.openMin || nowMin >= sched.closeMin) return { open: false, text: 'Cerrado' };
  return { open: true, text: 'Abierto · cierra ' + t12(sched.close) };
}

function coverName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return esc(name || '');
  const last = parts.pop();
  return esc(parts.join(' ')) + ' <em>' + esc(last) + '</em>';
}

function coverLogo() {
  const b = state.business;
  if (b.logoDataUrl) return '<img class="cover-logo" alt="" src="' + esc(b.logoDataUrl) + '">';
  return '<div class="cover-logo fallback">' + esc((b.name || 'N').slice(0, 1).toUpperCase()) + '</div>';
}

function coverHours(days) {
  const names = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const list = order.map((d) => (days || []).find((x) => x.dow === d)).filter(Boolean);
  if (!list.length) return '';
  const bits = [];
  let i = 0;
  while (i < list.length) {
    const cur = list[i];
    const key = cur.closed ? 'closed' : String(cur.open) + '-' + String(cur.close);
    let j = i;
    while (j + 1 < list.length) {
      const next = list[j + 1];
      const nk = next.closed ? 'closed' : String(next.open) + '-' + String(next.close);
      if (nk !== key) break;
      j += 1;
    }
    const label = i === j ? names[cur.dow] : names[list[i].dow] + ' a ' + names[list[j].dow];
    bits.push(esc(cur.closed ? label + ' cerrado' : label + ' ' + t12(cur.open) + ' a ' + t12(cur.close)));
    i = j + 1;
  }
  return bits.join('<br>');
}

function renderCover() {
  const b = state.business;
  const status = liveStatus();
  const featured = activeServices(state).slice(0, 4).map((s) => {
    return '<button type="button" class="cover-svc" data-svc="' + s.id + '" data-testid="featured-service">'
      + ic(s.icon || 'sparkle', 22) + '<div class="n">' + esc(s.name) + '</div>'
      + '<div class="p">' + money(s.price) + '</div><div class="d">' + durTxt(s.durationMin) + '</div></button>';
  }).join('');
  const photo = b.localPhotoUrl
    ? '<img class="cover-photo" src="' + esc(b.localPhotoUrl) + '" alt="Foto del local" loading="lazy">'
    : '';
  const address = b.address
    ? '<div>' + ic('map-pin', 17) + '<span>' + esc(b.address) + '</span></div>'
    : '';
  const hours = coverHours(b.hours);
  return '<div class="scroll cover" data-testid="book-cover">'
    + '<div class="cover-top">' + coverLogo()
    + '<div class="cover-status' + (status.open ? '' : ' closed') + '"><span class="dot"></span>' + esc(status.text) + '</div></div>'
    + '<div class="pad cover-body">'
    + '<div class="cover-kicker">' + esc(giro.label || giro.kicker) + '</div>'
    + '<h1 class="cover-name">' + coverName(b.name) + '</h1>' + changeBranchLink()
    + photo
    + '<div class="cover-facts">' + address
    + (hours ? '<div>' + ic('clock', 17) + '<span>' + hours + '</span></div>' : '')
    + '</div>'
    + '<div class="cover-cta"><button type="button" class="btn primary" data-book-start data-testid="book-start">' + ic('calendar-plus', 20) + esc(v().bookCta || 'Agendar cita') + '</button></div>'
    + (featured ? '<div class="cover-svcs"><div class="hd"><h2>Servicios destacados</h2><button type="button" data-see-services>Ver todos ' + ic('arrow-right', 14) + '</button></div><div class="grid">' + featured + '</div></div>' : '')
    + '</div></div>';
}

function renderServices() {
  const rows = activeServices(state).map((s) => {
    const on = book.serviceId === s.id;
    return '<button type="button" class="row' + (on ? ' on' : '') + '" data-svc="' + s.id + '" data-testid="service" data-duration="' + s.durationMin + '" data-name="' + esc(s.name) + '">'
      + '<span class="ibox">' + ic(s.icon || 'sparkle', 20) + '</span><span class="t"><span class="n">' + esc(s.name) + '</span>'
      + '<span class="d">' + ic('clock', 13) + ' ' + durTxt(s.durationMin) + (s.note ? ' · ' + esc(s.note) : '') + '</span></span>'
      + '<span class="p">' + money(s.price) + '</span></button>';
  }).join('');
  const s = (state.services || []).find((x) => x.id === book.serviceId) || activeServices(state)[0];
  return head(1) + '<div class="scroll pad-action"><div class="pad"><div class="eyebrow">' + esc(giro.kicker) + '</div>'
    + '<h1 class="h1" style="margin-top:8px">' + esc(v().serviceQuestion) + '</h1>'
    + placeViewHtml(state.business)
    + '<div class="list" style="margin-top:16px">' + rows + '</div></div></div>'
    + '<div class="actionbar"><div class="sum"><span>' + esc(s ? s.name : '') + '</span><b>' + (s ? money(s.price) : '') + '</b></div>'
    + '<button type="button" class="btn primary" data-next data-testid="wizard-next" data-check-visible="1">Continuar ' + ic('arrow-right', 18) + '</button></div>';
}

function hoursHtml(slots, dateISO, gap) {
  const closed = daySchedule(state.business, dateISO).closed;
  const buttons = slots.map((s) => {
    const on = s.free && book.start === s.start;
    return '<button type="button" class="slot' + (on ? ' on' : '') + '" data-slot="' + s.start + '" data-testid="slot" data-start="' + s.start + '" data-end="' + s.end + '"'
      + (s.free ? '' : ' disabled') + '>' + t12(s.start) + '</button>';
  }).join('');
  const anyFree = slots.some((s) => s.free);
  const empty = closed ? 'Este día está cerrado.' : 'Ya no hay horarios libres. Prueba otro día o con alguien más.';
  const style = gap ? ' style="margin-top:12px"' : '';
  return (buttons ? '<div class="slots"' + style + '>' + buttons + '</div>' : '')
    + (anyFree ? '' : '<div class="empty" data-testid="no-slots">' + empty + '</div>');
}

function renderHorario() {
  const dur = durationFor(state, book.serviceId, 45);
  const people = activeStaff(state);
  const soloPlan = (state.business.plan || '') === 'solo' || people.length <= 1;
  const showStaff = hasModule(giro, 'equipo') && people.length > 1 && !soloPlan;
  const staffBtns = [{ id: 'any', name: 'Sin preferencia', role: 'Quien esté libre' }].concat(people).map((p) => {
    const on = book.staffId === p.id;
    return '<button type="button" class="bb' + (on ? ' on' : '') + '" data-staff="' + p.id + '" data-testid="staff" data-staff-id="' + p.id + '">'
      + roleAvatar(p.id==='any'?'generic':'professional',giro.id,40) + '<div class="n">' + esc(p.name) + '</div><div class="r">' + esc(p.role || '') + '</div></button>';
  }).join('');
  const days = [];
  for (let i = 0; i < 14; i++) days.push(addDays(todayISO(), i));
  const dayBtns = days.map((ds) => {
    const closed = daySchedule(state.business, ds).closed;
    const on = book.date === ds;
    return '<button type="button" class="day' + (on ? ' on' : '') + (closed ? ' off' : '') + '" data-date="' + ds + '" data-testid="pick-date">'
      + '<span class="w">' + DOW_S[dow(ds)] + '</span><span class="n">' + ds.slice(8) + '</span></button>';
  }).join('');
  const slots = freeSlots(state, book.staffId, book.date, dur, null);
  const ok = book.start && slots.some((s) => s.free && s.start === book.start);
  return head(2) + '<div class="scroll pad-action"><div class="pad"><div class="eyebrow">Paso 2 de 3</div>'
    + '<h1 class="h1" style="margin-top:8px">' + esc(soloPlan ? '¿A qué hora?' : v().whoQuestion) + '</h1>'
    + (showStaff ? '<div class="sec"><h3>' + esc(v().staffOne) + '</h3></div><div class="staffs">' + staffBtns + '</div>' : '')
    + '<div class="sec"><h3>Día</h3></div><div class="days">' + dayBtns + '</div>'
    + '<div class="sec"><h3>Hora</h3><span class="m2">' + esc(svcName(book.serviceId)) + ' · ' + durTxt(dur) + '</span></div>'
    + hoursHtml(slots, book.date)
    + '</div></div>'
    + '<div class="actionbar"><div class="sum"><span>' + (ok ? cap(longDate(book.date)) + ' · ' + t12(book.start) : 'Elige una hora libre') + '</span><b>' + money((state.services.find((x) => x.id === book.serviceId) || {}).price || 0) + '</b></div>'
    + '<button type="button" class="btn primary" data-next data-testid="wizard-next" data-check-visible="1"' + (ok ? '' : ' disabled') + '>Continuar ' + ic('arrow-right', 18) + '</button></div>';
}

function updatePublicValidation(){
 const name=document.getElementById('c-name'),phone=document.getElementById('c-phone'),email=document.getElementById('c-email'),button=document.querySelector('[data-confirm]');
 if(!name||!phone||!email||!button)return;
 const err=contactErrors(name.value,phone.value,email.value);
 fieldFeedback(name,err.name);fieldFeedback(phone,err.phone);fieldFeedback(email,err.email);
 if(!appointmentBusy)button.disabled=Object.values(err).some(Boolean);
}
document.getElementById('app').addEventListener('input',updatePublicValidation);
document.getElementById('app').addEventListener('change',updatePublicValidation);
document.getElementById('app').addEventListener('focusout',e=>{if(['c-name','c-phone','c-email'].includes(e.target.id)){e.target.dataset.touched='1';updatePublicValidation();}});
function renderDatos() {
  const dur = durationFor(state, book.serviceId, 45);
  const end = addMinutes(book.start, dur);
  const who = book.staffId === 'any' ? 'Quien esté libre' : ((staffById(state, book.staffId) || {}).name || '');
  const s = state.services.find((x) => x.id === book.serviceId);
  return head(3) + '<div class="scroll pad-action"><div class="pad"><div class="eyebrow">Paso 3 de 3</div>'
    + '<h1 class="h1" style="margin-top:8px">¿A nombre de quién?</h1>'
    + '<p class="sub">Tu nombre, tu <i>WhatsApp</i> y tu correo. No hay que crear cuenta ni bajar ninguna <i>app</i>.</p>'
    + '<div class="ticket"><div class="hd"><b>' + esc(s ? s.name : '') + '</b><span class="price">' + money(s ? s.price : 0) + '</span></div>'
    + '<div class="dl"><div class="r"><span class="k">Día</span><span class="v">' + esc(cap(longDate(book.date))) + '</span></div>'
    + '<div class="r"><span class="k">Hora</span><span class="v">' + t12(book.start) + ' a ' + t12(end) + '</span></div>'
    + '<div class="r"><span class="k">' + esc(v().staffOne) + '</span><span class="v">' + esc(who) + '</span></div></div></div>'
    + '<div class="form"><div class="f"><label for="c-name">Tu nombre</label><div class="inp">' + ic('user', 18)
    + '<input id="c-name" data-testid="client-name" autocomplete="name" placeholder="Nombre y apellido"></div></div>'
    + '<div class="f" data-phone-field><p class="err field-err" id="phone-err" hidden></p><label for="c-phone">Tu <i>WhatsApp</i></label><div class="inp" id="phone-wrap"><span class="pre">+52</span>'
    + '<input id="c-phone" data-testid="client-phone" inputmode="numeric" autocomplete="tel" placeholder="222 000 0000"></div></div>'
    + '<div class="f"><label for="c-email">Tu correo electrónico</label><div class="inp">' + ic('paper-plane-right', 18)
    + '<input id="c-email" data-testid="client-email" type="email" inputmode="email" autocomplete="email" maxlength="320" placeholder="Correo para confirmación" required></div>'
    + '<p class="helper"><span>Te enviaremos la confirmación y cualquier cambio de tu cita a este correo.</span></p></div></div>'
    + (nearStartText(book.date,book.start)?'<p class="note">'+ic('clock',16)+'<span>'+esc(nearStartText(book.date,book.start))+' Confirma solo si puedes llegar a tiempo.</span></p>':'')
    + '<p class="err" id="err" hidden></p>'
    + '<p class="note">' + ic('lock-simple', 16) + '<span>El negocio podrá contactarte en tu WhatsApp. No se envían recordatorios automáticos por WhatsApp.</span></p>'
    + '</div></div>'
    + '<div class="actionbar"><button type="button" class="btn primary" data-confirm data-testid="confirm-booking" data-check-visible="1" disabled>' + ic('check', 18) + 'Confirmar cita</button></div>';
}

function renderDone(appt) {
  const manage = citaUrl(appt.code);
  const reference=appointmentReference(appt);
  const phone = digits(state.business.whatsapp);
  const contact = phoneOk(phone) ? waHref(phone, 'Hola, acabo de reservar una cita en ' + state.business.name + ' para el ' + longDate(appt.date) + ' a las ' + t12(appt.start) + '. Gracias.') : '';
  return '<div class="scroll"><div class="pad" style="padding-top:calc(28px + var(--sat))">'
    + '<div class="confirm-hero" data-testid="confirm-logo">' + mark(88) + '</div>'
    + '<h1 class="h1" style="margin-top:16px;text-align:center">Cita confirmada</h1>'
    + '<p class="sub" style="text-align:center">Quedó apartada, ' + esc(appt.clientName.split(' ')[0]) + '. Guarda tu liga personal por si necesitas cambiarla.</p>'
    + emailNote()
    + ticket(appt)
    + placeViewHtml(state.business)
    + (reference?'<div class="helper" style="text-align:center">Referencia de cita</div><div class="code" data-testid="booking-code">'+esc(reference)+'</div>':'')
    + '<div class="linkbox"><div class="k">Tu liga personal</div><div class="u" data-testid="manage-link">' + esc(manage) + '</div>'
    + '<button type="button" class="btn outline" data-copy-manage="' + esc(manage) + '">' + ic('link', 18) + 'Copiar enlace</button>'
    + '<a class="btn outline" href="' + esc(manage) + '">' + ic('pencil-simple', 18) + esc(v().changeAppointment) + ' o cancelar</a>'
    + '<p class="helper">Puedes hacerlo hasta ' + state.business.cancelHours + ' horas antes.</p></div>'
    + (contact ? '<a class="btn outline" data-testid="wa-contact-business" href="' + esc(contact) + '" target="_blank" rel="noopener noreferrer">' + ic('whatsapp-logo', 18) + 'Avisar al negocio por WhatsApp</a><p class="helper">Abre WhatsApp para enviar el mensaje tú mismo. Tu cita ya está confirmada.</p>' : '')
    + '<footer class="confirm-foot" data-testid="confirm-mascot">' + mascotHtml(48, 'mascot-done', giro.mascotConfirmed) + '<span>Hecho con Temporu</span></footer>'
    + '</div></div>';
}

function ticket(appt) {
  const who = appt.staffName || ((staffById(state, appt.staffId) || {}).name || '');
  const role = (staffById(state, appt.staffId) || {}).role || '';
  return '<div class="ticket"><div class="hd"><b>' + esc(appt.serviceName) + '</b><span class="price">' + money(appt.price) + '</span></div><div class="dl">'
    + '<div class="r"><span class="k">Día</span><span class="v">' + esc(cap(longDate(appt.date))) + '</span></div>'
    + '<div class="r"><span class="k">Hora</span><span class="v" data-testid="detail-end" data-start="' + esc(appt.start) + '" data-end="' + esc(appt.end) + '">' + t12(appt.start) + ' a ' + t12(appt.end) + '</span></div>'
    + '<div class="r"><span class="k">' + esc(v().staffOne) + '</span><span class="v person-line"><span>' + esc(who) + '</span>'
    + (role ? '<span class="role-chip">' + esc(role) + '</span>' : '') + '</span></div>'
    + '<div class="r"><span class="k">Dónde</span><span class="v">' + esc(state.business.name) + (state.business.address ? ' · ' + esc(state.business.address) : '') + '</span></div>'
    + '</div></div>';
}

function renderPaused() {
  return '<div class="scroll"><div class="pad" style="padding-top:calc(36px + var(--sat))">' + mark()
    + '<h1 class="h1" style="margin-top:16px">' + esc(state.business.name) + '</h1>'
    + '<p class="sub" data-testid="booking-paused">Por ahora no estamos tomando citas nuevas. Si ya tienes una, usa la liga que te mandamos para verla.</p>'
    + placeViewHtml(state.business) + changeBranchLink() + '</div></div>';
}

function paintBook() {
  if (ro()) { render(renderPaused()); return; }
  if (!activeServices(state).length || !activeStaff(state).length) {
    render('<div class="scroll"><div class="pad" style="padding-top:40px"><p class="sub">Este negocio todavía no tiene servicios publicados.</p>'+changeBranchLink()+'</div></div>');
    return;
  }
  if (book.done) { render(renderDone(book.done)); return; }
  if (book.home) { render(renderCover()); return; }
  if (book.step === 1) render(renderHorario());
  else if (book.step === 2) render(renderDatos());
  else render(renderServices());
}

function bookingEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!email) return '';
  if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function emailNote() {
  if (!book || !book.emailKept || !book.email) return '';
  const sent = book.mail && book.mail.sent;
  if (sent) {
    return '<p class="note" data-testid="email-note">' + ic('paper-plane-right', 16)
      + '<span>Te mandamos la confirmación a <b>' + esc(book.email) + '</b>. Ahí van tu referencia y tu liga.</span></p>';
  }
  const reason = book.mail && book.mail.reason;
  if (reason === 'not_configured' || reason === 'qa_delivery_disabled') {
    return '<p class="note" data-testid="email-note">' + ic('paper-plane-right', 16)
      + '<span>Guardamos <b>' + esc(book.email) + '</b>. El envío de correo está desactivado en este momento. Guarda tu referencia y tu liga.</span></p>';
  }
  return '<p class="note" data-testid="email-note">' + ic('paper-plane-right', 16)
    + '<span>Guardamos <b>' + esc(book.email) + '</b>. No se pudo enviar la confirmación por correo. Guarda tu referencia y tu liga.</span></p>';
}

function showPhoneErr(msg) {
  const err = document.getElementById('phone-err');
  const wrap = document.getElementById('phone-wrap');
  if (err) { err.hidden = !msg; err.textContent = msg || ''; }
  if (wrap) wrap.classList.toggle('is-invalid', !!msg);
}

async function confirmBooking() {
  if (ro()) { toast('Este negocio está en modo consulta.'); return; }
  const name = document.getElementById('c-name').value.trim();
  const phone = document.getElementById('c-phone').value;
  const emailInput = document.getElementById('c-email');
  const email = bookingEmail(emailInput ? emailInput.value : '');
  const validation=contactErrors(name,phone,emailInput?.value||'');
  if(Object.values(validation).some(Boolean)){
    fieldFeedback(document.getElementById('c-name'),validation.name,true);
    fieldFeedback(document.getElementById('c-phone'),validation.phone,true);
    fieldFeedback(emailInput,validation.email,true);
    showErr(Object.values(validation).find(Boolean));return;
  }
  if (!name) { showErr('Escribe tu nombre para apartar la cita.'); return; }
  if (!phoneOk(phone)) { showPhoneErr('Faltan números: el WhatsApp lleva 10 dígitos.'); return; }
  showPhoneErr('');
  if (!email) { showErr('Revisa tu correo: tiene que verse como nombre@correo.com.'); return; }
  if (data.kind === 'supabase') {
    await confirmBookingRemote(name, phone, email);
    return;
  }
  const dur = durationFor(state, book.serviceId, 45);
  const staffId = assignStaff(state, book.staffId, book.date, book.start, dur, null);
  if (!staffId) { toast('Ese horario acaba de ocuparse. Elige otro.'); book.step = 1; book.start = ''; paintBook(); return; }
  const end = addMinutes(book.start, dur);
  const svc = state.services.find((s) => s.id === book.serviceId);
  const st = staffById(state, staffId);
  let client = (state.clients || []).find((c) => digits(c.whatsapp) === digits(phone));
  if (!client) {
    client = { id: uid('cli'), name, whatsapp: digits(phone), notes: '', freqWeeks: giro.returnWeeks, createdAt: new Date().toISOString() };
    state.clients.push(client);
  } else client.name = name;
  const code = uniqueCode((state.appointments || []).map((a) => a.code));
  const appt = {
    id: uid('cit'),
    code,
    referenceCode: makeReferenceCode(),
    clientId: client.id,
    clientName: name,
    whatsapp: digits(phone),
    staffId,
    staffName: st ? st.name : '',
    serviceId: svc.id,
    serviceName: svc.name,
    date: book.date,
    start: book.start,
    end,
    durationMin: dur,
    price: svc.price,
    status: 'confirmada',
    source: 'linea',
    bookingOrigin,
    notes: '',
    clientEmail: email,
    createdAt: new Date().toISOString(),
  };
  state.appointments.push(appt);
  state = await data.save(state);
  book.email = email;
  book.emailKept = !!email;
  book.mail = { sent: false, reason: email ? 'not_configured' : 'no_email' };
  book.done = appt;
  paintBook();
}

async function confirmBookingRemote(name, phone, email) {
  try {
    const appt = await data.bookPublic({
      slug: state.business.slug,
      serviceId: book.serviceId,
      staffId: book.staffId,
      date: book.date,
      start: book.start,
      name,
      whatsapp: digits(phone),
      email,
      bookingOrigin,
    });
    const dropped = !!appt.emailDropped;
    if (dropped) delete appt.emailDropped;
    book.email = dropped ? '' : email;
    book.emailKept = !dropped && !!email;
    book.mail = { sent: false, reason: book.emailKept ? 'not_configured' : 'no_email' };
    if (book.emailKept && data.sendCitaConfirmacion) {
      try {
        book.mail = await data.sendCitaConfirmacion(appt.code);
      } catch (mailErr) {
        book.mail = { sent: false, reason: 'error' };
      }
    }
    book.done = appt;
    paintBook();
  } catch (err) {
    toast(esc(err.message || 'No se pudo apartar ese horario.'));
    try {
      const fresh = await data.loadPublic(state.business.slug);
      if (fresh) state = fresh;
    } catch (e) { /* se queda lo que ya teníamos */ }
    book.step = 1;
    book.start = '';
    paintBook();
  }
}

function renderCita() {
  const appt = found.appt;
  const alive = appt.status !== 'cancelada';
  const ended=appointmentTimeEnded(appt.date,appt.end||addMinutes(appt.start,appt.durationMin),appt.status);
  const allowed = !ended&&canChange(appt, state.business.cancelHours);
  let extra = '';
  if (!alive) {
    extra = '<div class="note">' + ic('info', 16) + '<span>Esta cita está cancelada y el horario quedó libre.</span></div>';
  } else if (ended) {
    extra = '<div class="note">'+ic('clock',16)+'<span>El horario de esta cita ya transcurrió. Puedes consultar sus datos.</span></div>';
  } else if (changing) {
    extra = renderChange();
  } else if (ro()) {
    extra = '<div class="note" data-testid="readonly-banner">' + ic('info', 16) + '<span>Por ahora esta agenda está en modo consulta. Puedes ver tu cita, pero no cambiarla desde aquí.</span></div>';
  } else if (allowed) {
    extra = '<div class="note">' + ic('clock', 16) + '<span>Puedes cambiarla o cancelarla hasta <b>' + state.business.cancelHours + ' horas antes</b>.</span></div>'
      + '<div class="btn-row"><button type="button" class="btn primary" data-change data-testid="manage-change" data-check-visible="1">' + ic('arrows-clockwise', 18) + esc(v().changeAppointment) + '</button>'
      + '<button type="button" class="btn danger" data-ask-cancel data-testid="manage-cancel">' + ic('x-circle', 18) + esc(v().cancelAppointment) + '</button></div>';
  } else {
    extra = '<div class="note">' + ic('warning-circle', 16) + '<span>Ya falta poco para tu cita, así que no se puede mover en línea. Escríbele al negocio por <i>WhatsApp</i>.</span></div>';
  }
  const pose = changing
    ? mascotHtml(64, 'mascot-cita', 'poses/general-avisos.webp')
    : mascotHtml(76, 'mascot-cita', giro.mascotConfirmed);
  return '<div class="scroll"><div class="pad" style="padding-top:calc(24px + var(--sat))"><div class="cita-hero">' + pose + '</div><div class="eyebrow" style="margin-top:12px">' + esc(v().yourAppointment) + '</div>'
    + '<h1 class="h1" style="margin-top:8px">' + (alive ? 'Hola, ' + esc(appt.clientName.split(' ')[0]) : 'Cita cancelada') + '</h1>'
    + ticket(appt) + placeViewHtml(state.business) + extra + '</div></div>';
}

function renderChange() {
  const appt = found.appt;
  const dur = appt.durationMin;
  const days = [];
  for (let i = 0; i < 14; i++) days.push(addDays(todayISO(), i));
  const dayBtns = days.map((ds) => '<button type="button" class="day' + (book.date === ds ? ' on' : '') + '" data-date="' + ds + '" data-testid="pick-date"><span class="w">' + DOW_S[dow(ds)] + '</span><span class="n">' + ds.slice(8) + '</span></button>').join('');
  const slots = freeSlots(state, appt.staffId, book.date, dur, appt.id);
  const end = book.start ? addMinutes(book.start, dur) : '';
  return '<div class="sec"><h3>Nuevo horario</h3></div><div class="days">' + dayBtns + '</div>'
    + hoursHtml(slots, book.date, true)
    + '<div class="endline" data-testid="appt-end" data-end="' + esc(end) + '" data-duration="' + dur + '">'
    + (end ? 'Termina a las <b>' + t12(end) + '</b>. Se calcula con los ' + dur + ' min del servicio.' : 'Elige la nueva hora.')
    + '</div>'
    + '<div class="btn-row"><button type="button" class="btn primary" data-save-change data-testid="save-change"' + (book.start ? '' : ' disabled') + '>Confirmar cambio</button></div>';
}

async function saveChange() {
  if (ro()) return;
  const appt = found.appt;
  if (appointmentTimeEnded(appt.date,appt.end||addMinutes(appt.start,appt.durationMin),appt.status)||!canChange(appt, state.business.cancelHours)) { toast('Ya no se puede cambiar en línea.'); return; }
  if (data.kind === 'supabase') {
    try {
      const next = await data.reschedulePublic({ code: appt.code, date: book.date, start: book.start });
      found.appt = next;
      const at = (state.appointments || []).findIndex((a) => a.id === next.id);
      if (at >= 0) state.appointments[at] = Object.assign({}, state.appointments[at], next);
      changing = false;
      toast('Listo, cambiamos tu horario');
      render(renderCita());
    } catch (err) {
      toast(esc(err.message || 'No se pudo cambiar el horario.'));
    }
    return;
  }
  const dur = appt.durationMin;
  const staffId = assignStaff(state, appt.staffId, book.date, book.start, dur, appt.id);
  if (!staffId) { toast('Ese horario ya no está libre.'); return; }
  appt.date = book.date;
  appt.start = book.start;
  appt.end = addMinutes(book.start, dur);
  appt.durationMin = dur;
  appt.updatedAt = new Date().toISOString();
  state = await data.save(state);
  changing = false;
  toast('Listo, cambiamos tu horario');
  render(renderCita());
}

async function doCancel() {
  closeSheet();
  const appt = found.appt;
  if (ro() || appointmentTimeEnded(appt.date,appt.end||addMinutes(appt.start,appt.durationMin),appt.status)||!canChange(appt, state.business.cancelHours)) return;
  if (data.kind === 'supabase') {
    try {
      const next = await data.cancelPublic(appt.code);
      found.appt = next;
      const at = (state.appointments || []).findIndex((a) => a.id === next.id);
      if (at >= 0) state.appointments[at] = Object.assign({}, state.appointments[at], next);
      toast('Cancelamos tu cita. El horario quedó libre.');
      render(renderCita());
    } catch (err) {
      toast(esc(err.message || 'No se pudo cancelar la cita.'));
    }
    return;
  }
  appt.status = 'cancelada';
  appt.updatedAt = new Date().toISOString();
  state = await data.save(state);
  toast('Cancelamos tu cita. El horario quedó libre.');
  render(renderCita());
}

function bootBook() {
  const svc = activeServices(state)[0];
  book = {
    home: true,
    step: 0,
    serviceId: svc ? svc.id : '',
    staffId: 'any',
    date: addDays(todayISO(), 1),
    start: '',
    done: null,
  };
  paintBook();
}

document.getElementById('app').addEventListener('click', (e) => {
  if (page === 'cita' && location.hash.startsWith('#ausencia=')) return;
  const t = e.target.closest('button, a');
  if (!t || !document.getElementById('app').contains(t)) return;
  if (t.hasAttribute('data-retry-public')) { location.reload(); return; }
  if (appointmentBusy) { e.preventDefault(); return; }
  if (t.dataset.copyManage) {
    copyText(t.dataset.copyManage).then((ok) => toast(ok ? 'Enlace copiado' : 'No se pudo copiar'));
    return;
  }
  if (t.hasAttribute('data-back')) {
    if (page === 'reservar' && book && !book.done) {
      if (!book.home && book.step === 0) { book.home = true; paintBook(); }
      else if (book.step > 0) { book.step -= 1; paintBook(); }
    } else if (changing) { changing = false; render(renderCita()); }
    return;
  }
  if (t.hasAttribute('data-book-start') && book) {
    book.home = false;
    book.step = 0;
    paintBook();
    return;
  }
  if (t.hasAttribute('data-see-services') && book) {
    book.home = false;
    book.step = 0;
    paintBook();
    return;
  }
  if (t.dataset.svc && book) {
    book.serviceId = t.dataset.svc;
    if (book.home) { book.home = false; book.step = 0; }
    paintBook();
    return;
  }
  if (t.hasAttribute('data-next') && book) {
    if (book.step === 0 && !book.serviceId) return;
    book.home = false;
    book.step += 1;
    if (book.step === 1) book.start = '';
    paintBook();
    return;
  }
  if (t.dataset.staff && book) { book.staffId = t.dataset.staff; book.start = ''; paintBook(); return; }
  if (t.dataset.date) {
    book.date = t.dataset.date;
    book.start = '';
    if (page === 'cita') render(renderCita());
    else paintBook();
    return;
  }
  if (t.dataset.slot) {
    book.start = t.dataset.slot;
    if (page === 'cita') render(renderCita());
    else paintBook();
    return;
  }
  if (t.hasAttribute('data-confirm')) { appointmentAction(t, confirmBooking); return; }
  if (t.hasAttribute('data-change')) {
    changing = true;
    book = { date: found.appt.date, start: '', staffId: found.appt.staffId };
    render(renderCita());
    return;
  }
  if (t.hasAttribute('data-ask-cancel')) {
    openSheet('<h3>¿Cancelar tu cita?</h3><p>Se libera el horario para alguien más.</p><div class="btn-row">'
      + '<button type="button" class="btn danger" data-cancel-yes data-testid="confirm-cancel">Sí, cancelar</button>'
      + '<button type="button" class="btn outline" data-sheet-no>No, conservarla</button></div>');
    return;
  }
  if (t.hasAttribute('data-save-change')) appointmentAction(t, saveChange);
});

bindSheet((btn) => {
  if (btn.hasAttribute('data-cancel-yes')) appointmentAction(btn, doCancel);
});

async function main() {
  if (data.kind === 'blocked') { showBlocked(data.message); return; }
  try {
    await openPage();
  } catch (err) {
    unavailable();
  }
}

async function openPage() {
  if (page === 'cita') {
    const offerToken=new URLSearchParams(location.hash.slice(1)).get('ausencia');
    if(offerToken&&data.absencePublicOffer){mountAbsenceOffer(data,offerToken,document.getElementById('app'));return;}
    const code = (qs('codigo') || '').trim().toUpperCase();
    if (!code) { missing('Falta la liga de la cita.'); return; }
    if(data.kind==='supabase'&&!codeOk(code)){missing('Esta referencia no permite abrir la cita. Pide al negocio una liga personal actualizada.');return;}
    found = data.kind === 'supabase' ? await data.findPublic(code) : await data.findByCode(code);
    if (!found) {
      missing('No encontramos la cita. Comprueba tu liga personal o contacta al negocio.');
      return;
    }
    state = found.state;
    giro = getGiro(state.business.giroId);
    applyTheme(giro, state.business.brandColor);
    document.title = v().yourAppointment + ' · ' + state.business.name + ' · Temporu';
    render(renderCita());
    return;
  }
  const nested = parseProBookingPath(location.pathname,location.search);
  let slug = nested?.brand || bookingSlugFromLocation(location.pathname,location.search);
  if (slug && data.proPublicLocations) {
    const locations = await data.proPublicLocations(slug);
    if (!Array.isArray(locations)) throw Error('No se pudo abrir el selector.');
    if (nested) {
      const local = locations.find(row => row.local_slug === nested.local);
      if (!local) { missing('No encontramos esa sucursal disponible.',locations.length?'<a class="btn outline" href="/negocios/'+encodeURIComponent(slug)+'">Ver sucursales disponibles</a>':''); return; }
      if(locations.length>1)branchSelectorUrl='/negocios/'+encodeURIComponent(slug);
      slug = local.slug;
    } else if (locations.length > 1) {
      applyTheme(getGiro('barberia'),null);
      document.title='Elige tu sucursal · Temporu';
      render('<div class="scroll"><div class="pad" style="padding-top:calc(24px + var(--sat))"><h1 class="h1">Elige tu sucursal</h1><div class="form" data-testid="branch-selector">'+locations.map(row=>'<article class="hcard" style="margin-top:12px"><div class="row"><div class="ibox">'+ic('map-pin',20)+'</div><div class="t"><h3>'+esc(row.name)+'</h3>'+(row.address?'<p class="sub">'+esc(row.address)+'</p>':'')+'</div></div><a class="btn primary" href="/negocios/'+encodeURIComponent(slug)+'/'+encodeURIComponent(row.local_slug)+'">Reservar</a></article>').join('')+'</div></div></div>');
      return;
    } else if(locations.length===1) { slug=locations[0].slug; }
  } else if(nested) {missing('No encontramos esa sucursal.');return;}
  state = slug ? await (data.kind === 'supabase' ? data.loadPublic(slug) : data.load(slug)) : null;
  if (!state) { missing('Revisa la liga que te compartieron. Cada negocio tiene la suya.'); return; }
  giro = getGiro(state.business.giroId);
  applyTheme(giro, state.business.brandColor);
  document.title = state.business.name + ' · Temporu';
  bootBook();
}

main();


