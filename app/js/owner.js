import {staffHoursEditor,changeStaffHoursEditor,readStaffHours,saveWeeklyHours} from './staff-hours.js?v=20261230f1';
import {nearStartText,cityClock} from './team/agenda-editor.js?v=20261230f1';
// Absence return history release.
import {contactErrors,fieldFeedback,pendingButton,mailStatus} from './booking-feedback.js?v=11045699ca';
import {openAbsenceManager,dispatchPendingAbsenceMail} from './absence-management.js?v=20261230f1';
import {applyProBrandLabel} from './team/pro-ui.js?v=ecd1a0a3a3';
/** Agenda del dueño. Sin Supabase abre directo. Con Supabase pide la cuenta del dueño. */
import {
  activeServices, activeStaff, assignStaff, daySchedule, durationFor, nextWalkin, serviceById, staffById, staffFree, exceptionalOwnerStaff,
} from './availability.js?v=20261230f1';
import { catOptions, colorPickerHtml, durOptions, hoursEditor, hoursError, readHours, syncColorPicker, toggleDay } from './bits.js?v=36e1dcddff';
import { promptAuth, showBlocked } from './auth.js?v=20270101login';
import { createData } from './data/index.js?v=20270101passkey';
import { chooseMembership, memberships } from './team/access.js?v=561b849608';
import { mountAdmin, mountMembershipPicker } from './team/panel.js?v=20261230f5';
import { hasAdvancedStats, statsRange, statsCsv } from './statistics.js?v=31a5e75722';
import { statisticsRequest, createStatisticsLoader } from './statistics-remote.js?v=eae8483847';
import { reportFor, renderStatistics, statCards, statsRemoteMessage } from './statistics-view.js?v=f1d4840379';
import { roleAvatar } from './team/role-avatar.js?v=c73b3ba3dc';
import { mountProEntry } from './team/pro-dashboard.js?v=20270101security';
import { mountProInvites, readProInviteLink, mountProTokenSetup } from './team/pro-invite-entry.js?v=63d23b66b1';
import { mountProLocations } from './team/pro-locations.js?v=c52fbcbdbf';
import { mountCommercialOwner } from './team/pro-commercial.js?v=51c7b7d06d';
import { mountOwnerTeam } from './team/owner-panel.js?v=20261229c4';
import {mountBusinessMedia} from './team/business-media.js?v=20261229a1';
import { applyTheme, bindSheet, closeSheet, copyText, fileToLogo, openSheet, toast } from './dom.js?v=dee1b89adc';
import { getGiro, hasModule } from './giros/index.js?v=3251423e05';
import { mascotHtml } from './brand.js?v=2357325906';
import { ic } from './icons.js?v=9435651878';
import { msgConfirm, msgDue, msgReminder, waHref } from './messages.js?v=5d6d731a5f';
import { getPlan, isReadOnly, planNameHtml, planPriceLine } from './plans.js?v=20261230e1';
import { destroyMap, mountPlaceEditor, mountPlaceView, placeEditorHtml, placeViewHtml } from './place.js?v=e7912d51dc';
import { clientBookUrl, clientCitaUrl } from './paths.js?v=e00f3d57f0';
import { loadExample, wipeOperations } from './seed.js?v=fd2a7b118b';
import { createTourHost } from './tour.js?v=ced689454a';
import {
  addDays, addMinutes, hhmm, cap, diffDays, digits, DOW_L, DOW_S, dow, durTxt, esc, firstName,
  initials, longDate, minutes, money, MON, phoneOk, phonePretty, qs, slugify, t12, todayISO, uid, uniqueCode, weekStart, appointmentReference, makeReferenceCode,
} from './util.js?v=4eeeb7f0e3';
import { appointmentOriginLabel } from './booking-origin.js?v=beee3d9696';

import {appointmentTimeAttributes,refreshElapsedCards,appointmentTimeEnded} from './agenda-time.js?v=20261229c4';
import {createAgendaRefresh,bindAgendaPolling,refreshButton,setRefreshBusy,renderAtScroll,sameAgenda} from './agenda-refresh.js?v=20261229f5';

import {createAgendaNotifications,notificationButton} from './agenda-notifications.js?v=20261230f5';
// The notification feed excludes activity by the signed-in actor on the server.

const data = createData();
const statsLoader=createStatisticsLoader(args=>data.team.bookingStatistics(args),()=>render());
function onlineStats(){return data.kind==='supabase';}
function statsEntry(){return onlineStats()?statsLoader.get(statisticsRequest(state,ui,ui.screen)):undefined;}
let state = null;
let giro = null;
let ui = null;
let accountEmail = '';
let accountUserId = 'local';
let canSelectBusiness = false;
let tourHost = null;
let saving = false;
let reloadRequired = false;
let mediaDispose=null;
let agendaEpoch=0;
let ownerNotifications=null;

function v() { return giro.vocab; }
function ro() { return isReadOnly(state.business, todayISO()); }
function mod(key) { return hasModule(giro, key); }
function writeOk() {
  if (saving) { toast('Espera a que termine el guardado.'); return false; }
  if (reloadRequired) { toast('Actualiza la agenda antes de guardar de nuevo.'); return false; }
  if (!ro()) return true;
  toast('Estás en modo consulta. Puedes ver todo, pero no hacer cambios.');
  return false;
}

function matchesSavedChange(current,expected){
  return current.appointments.find(a=>a.id===expected.id&&Object.entries(expected.fields).every(([k,v])=>String(a[k]??'')===String(v??'')));
}

async function persist(options) {
  if (!writeOk()) return false;
  saving = true;
  agendaEpoch++; // invalidate a response that began before this write
  try {
    state = await data.save(state, options);
    // A successful HTTP response is not a booking confirmation. Verify the
    // freshly loaded appointment, including contact details, before claiming success.
    if(options?.expectedChange&&!matchesSavedChange(state,options.expectedChange)){
      const error=new Error('Los datos de la cita no coinciden con el cambio solicitado. Revisa la agenda y vuelve a guardar.');
      error.definite=true;throw error;
    }
    reloadRequired=false;
    return true;
  } catch (err) {
    const message = err.message || 'No se pudo guardar.';
    if (data.kind === 'supabase') {
      // El commit de datos es atómico; una respuesta perdida no distingue un commit de un fallo.
      // Recargar siempre antes de repetir. Storage de logos es un flujo aparte.
      try {
        const fresh = await data.load(state.business.id);
        if (!fresh) throw new Error('No se pudo volver a abrir la agenda.');
        state = fresh;
        giro = getGiro(state.business.giroId);
        applyTheme(giro, state.business.brandColor);
        if (options?.recoverDraft) {
          const made=options.createdCode&&state.appointments.find(a=>a.code===options.createdCode);
          const changed=options.expectedChange&&matchesSavedChange(state,options.expectedChange);
          if(made||changed){reloadRequired=false;return true;}
          ui.screen=options.recoverScreen;ui.draft=options.recoverDraft;ui.walk=options.recoverWalk||ui.walk;
          reloadRequired=!err.definite;
          render();showErr(reloadRequired?'No pudimos comprobar el resultado. Vuelve a la agenda y actualiza antes de repetir.':message);
        } else {ui = freshUi();render();toast(esc(message + ' Se actualizó la agenda; revisa antes de repetir.'));}
      } catch (reloadErr) {
        reloadRequired = true;
        toast('No pudimos actualizar la agenda. Vuelve a la agenda y toca recargar.');
      }
    } else {
      toast(esc(message));
    }
    return false;
  } finally {
    saving = false;
  }
}

function hasExamples() {
  return [state.clients, state.appointments, state.blocks].some((items) => items.some((item) => item.example));
}

function freshUi() {
  return {
    screen: 'agenda',
    statsPeriod: 'month', statsFrom: todayISO().slice(0,7)+'-01', statsTo: todayISO(), statsStaff: '', statsService: '',
    date: todayISO(),
    mode: 'day',
    staff: 'all',
    query: '',
    seg: 'manana',
    clientId: null,
    draft: null,
    walk: null,
    svc: null,
    blk: null,
    back: 'agenda',
  };
}

function bookUrl() {
  const url=clientBookUrl(state.business.slug);
  return qs('proBranch')==='1'&&qs('proReturn')===state.business.id?url.replace(/\/$/,'')+'/principal':url;
}
function ownerUrl() {
  return new URL('index.html?n=' + encodeURIComponent(state.business.slug), location.href).href;
}
function citaUrl(code) {
  return clientCitaUrl(code);
}

function banner() {
  if (!ro()) return '';
  return '<div class="banner" data-testid="readonly-banner">' + ic('info', 18)
    + '<div><strong>Modo consulta</strong>Puedes ver todo, pero el plan está en pausa y no se pueden hacer cambios. Tus datos siguen aquí. Cuando quieras seguir, escríbele a quien te instaló la agenda.</div></div>';
}

function logoMark(size) {
  const b = state.business;
  if (b.logoDataUrl) return '<div class="mark" style="width:' + size + 'px;height:' + size + 'px"><img alt="" src="' + b.logoDataUrl + '"></div>';
  return '<div class="mark" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.38) + 'px">' + esc(initials(b.name)) + '</div>';
}

function topbar() {
  return '<div class="topbar">' + logoMark(40) + '<div class="who"><b>' + esc(state.business.name) + '</b><small>' + esc(giro.kicker) + '</small></div>' + (ui.screen==='agenda'?refreshButton('data-agenda-refresh',agendaRefresh.busy):'') + notificationButton(ownerNotifications?.unread||0) + '</div>';
}

function nav(active) {
  const items = [['agenda', 'calendar-dots', 'Agenda']];
  if (mod('resumen')) items.push(['resumen', 'chart-bar', 'Estadísticas']);
  if (mod('recordatorios') || mod('yaTeToca')) items.push(['avisos', 'inbox', 'Avisos']);
  if (mod('clientes')) items.push(['clientes', 'users', v().clientMany]);
  items.push(['negocio', 'storefront', 'Mi negocio']);
  return '<nav class="ownernav" style="grid-template-columns:repeat(' + items.length + ',1fr)" data-testid="owner-nav">'
    + items.map((it) => '<button type="button" data-nav="' + it[0] + '" data-testid="nav-' + it[0] + '" class="' + (active === it[0] || (active === 'ajustes' && it[0] === 'negocio') ? 'on' : '') + '">'
      + (it[1]==='inbox'?'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l3-9h12l3 9v7H3zM3 13h5l2 3h4l2-3h5"/></svg>':ic(it[1], 22)) + '<span>' + esc(it[2]) + '</span></button>').join('') + '</nav>';
}

function shell(inner, opts) {
  opts = opts || {};
  const pad = opts.action ? 'pad-action' : 'pad-nav';
  const sub = opts.sub
    ? '<div class="topbar"><button type="button" class="back" data-back aria-label="Atrás">' + ic('arrow-left', 18) + '</button><div class="who"><b>' + esc(opts.sub) + '</b><small>' + esc(state.business.name) + '</small></div></div>'
    : topbar();
  const proBack=data.kind==='supabase'&&qs('proBranch')==='1'&&qs('proReturn')?'<div class="pro-local-context pro-local-owner"><a href="/app/?pro='+encodeURIComponent(qs('proReturn'))+'&amp;proTab=locations">'+ic('arrow-left',20)+'<span><b>Volver a Temporu Pro</b><small>Gestionando '+esc(state.business.name)+' · Dueño</small></span>'+ic('storefront',23)+'</a></div>':'';
  return banner() + '<div class="scroll ' + pad + '" data-screen="' + esc(ui.screen) + '">' + proBack + sub + inner + '</div>'
    + (opts.action || '') + (opts.action ? '' : nav(opts.tab || 'agenda'));
}

function showErr(msg) {
  const el = document.getElementById('err');
  if (el) { el.hidden = false; el.textContent = msg; }
  else toast(esc(msg));
}

function go(screen, extra) {
  if(screen!=='detail')ui.created=false;
  if (extra) Object.assign(ui, extra);
  ui.screen = screen;
  render();
}

function staffColor(id) {
  const s = staffById(state, id);
  return s && s.color ? s.color : 'var(--ink)';
}

function apptCard(a) {
  const cx = a.status === 'cancelada';
  const originLabel = appointmentOriginLabel(a.source, a.bookingOrigin);
  const pills = (a.source === 'sincita' ? '<span class="pill walk">Sin cita</span>' : '')
    + (a.source === 'linea' ? '<span class="pill">' + esc(originLabel || 'Cita web') + '</span>' : '')
    + (cx ? '<span class="pill bad">Cancelada</span>' : '')
    + (a.example ? '<span class="pill">Ejemplo</span>' : '');
  return '<button type="button" class="card' + (cx ? ' cancel' : '') + (a.source === 'sincita' ? ' walk' : '') + '"' + appointmentTimeAttributes(a.date,a.end,a.status) + ' data-tour="appt-card" data-appt="' + a.id
    + '" data-testid="appt" data-start="' + a.start + '" data-end="' + a.end + '" data-status="' + (a.status || 'confirmada')
    + '" data-client="' + esc(a.clientName) + '" style="border-left-color:' + staffColor(a.staffId) + '"><div><div class="c">'
    + esc(a.clientName) + '</div>' + (pills ? '<div class="pills">' + pills + '</div>' : '')
    + '<div class="s">' + esc(a.serviceName) + ' · ' + t12(a.start) + ' a ' + t12(a.end) + ' · ' + money(a.price) + '</div></div>'
    + '<div class="who">' + roleAvatar('professional',giro.id,32) + esc(firstName(a.staffName || '')) + '</div></button>';
}

function screenAgenda() {
  const date = ui.date;
  const list = (state.appointments || []).filter((a) => ui.staff === 'all' || a.staffId === ui.staff);
  const dayList = list.filter((a) => a.date === date).slice().sort((a, b) => minutes(a.start) - minutes(b.start));
  const live = dayList.filter((a) => a.status !== 'cancelada');
  const income = live.reduce((t, a) => t + Number(a.price || 0), 0);
  const people = activeStaff(state);
  const soloOne = people.length <= 1 || state.business.plan === 'solo';
  if (soloOne && people[0] && ui.staff === 'all') ui.staff = people[0].id;
  const filters = soloOne
    ? (people[0] ? '<div class="filters"><button type="button" data-filter="' + people[0].id + '" class="on"><i class="dot" style="background:' + esc(people[0].color || 'var(--ink)') + '"></i>' + esc(people[0].name) + '</button></div>' : '')
    : '<div class="filters"><button type="button" data-filter="all" class="' + (ui.staff === 'all' ? 'on' : '') + '">Todos</button>'
    + people.map((p) => '<button type="button" data-filter="' + p.id + '" class="' + (ui.staff === p.id ? 'on' : '') + '"><i class="dot" style="background:' + esc(p.color || 'var(--ink)') + '"></i>' + esc(firstName(p.name)) + '</button>').join('')
    + '</div>';
  const view = '<div class="segm"><button type="button" data-view="day" data-testid="view-day" class="' + (ui.mode === 'day' ? 'on' : '') + '">Día</button>'
    + (mod('semana') ? '<button type="button" data-view="week" data-testid="view-week" class="' + (ui.mode === 'week' ? 'on' : '') + '">Semana</button>' : '')
    + '</div>';
  let body = '';
  if (ui.mode === 'week' && mod('semana')) {
    const start = weekStart(date);
    const cols = [];
    for (let i = 0; i < 7; i++) {
      const ds = addDays(start, i);
      const items = list.filter((a) => a.date === ds && a.status !== 'cancelada').sort((a, b) => minutes(a.start) - minutes(b.start));
      cols.push('<div class="wcol' + (ds === todayISO() ? ' today' : '') + '"><header><b>' + DOW_S[dow(ds)] + ' ' + ds.slice(8) + '</b><span>' + items.length + '</span></header>'
        + (items.map((a) => '<button type="button" class="witem"' + appointmentTimeAttributes(a.date,a.end,a.status) + ' data-appt="' + a.id + '" data-testid="appt" data-start="' + a.start + '" data-end="' + a.end + '" data-status="' + a.status + '" data-client="' + esc(a.clientName) + '"><b>' + esc(a.clientName) + '</b><span>' + t12(a.start) + ' · ' + esc(a.serviceName) + '</span></button>').join('')
          || '<div class="s" style="color:var(--muted);font-size:12px">Sin citas</div>')
        + '</div>');
    }
    const end = addDays(start, 6);
    const monthLabel = start.slice(5, 7) === end.slice(5, 7)
      ? Number(start.slice(8)) + ' al ' + Number(end.slice(8)) + ' de ' + MON[Number(end.slice(5, 7)) - 1]
      : Number(start.slice(8)) + ' de ' + MON[Number(start.slice(5, 7)) - 1] + ' al ' + Number(end.slice(8)) + ' de ' + MON[Number(end.slice(5, 7)) - 1];
    body = '<div class="hd-row"><div><div class="eyebrow">Semana</div><h1 class="h1" style="font-size:26px">' + monthLabel + '</h1></div>'
      + '<div class="datenav">'+(date!==todayISO()?'<button type="button" class="today-jump" data-today>Hoy</button>':'')+'<button type="button" data-shift="-7" aria-label="Semana anterior">' + ic('caret-left', 16) + '</button>'
      + '<button type="button" data-shift="7" aria-label="Semana siguiente">' + ic('caret-right', 16) + '</button></div></div>'
      + (data.kind==='supabase'&&data.absenceList?'<button type="button" class="btn outline sm abs-entry" data-owner-absence>'+ic('calendar-x',18)+'Gestionar ausencias</button>':'')
      + view + filters + '<div class="week" style="margin-top:12px">' + cols.join('') + '</div>';
  } else {
    const blocks = (state.blocks || []).filter((b) => {
      if (ui.staff !== 'all' && b.staffId !== 'all' && b.staffId !== ui.staff) return false;
      if (b.kind === 'comida') return true;
      return b.date === date;
    });
    const rows = [];
    blocks.forEach((b) => {
      const label = b.kind === 'comida' ? 'Comida' : b.kind === 'dia' ? 'Día libre' : 'Bloqueado';
      const when = b.kind === 'dia' ? 'Todo el día' : t12(b.from) + ' a ' + t12(b.to);
      const who = b.staffId === 'all' ? 'Todo el equipo' : firstName((staffById(state, b.staffId) || {}).name || '');
      rows.push({ m: b.kind === 'dia' ? -1 : minutes(b.from), html:
        '<div class="ap"><div class="tm">' + (b.kind === 'dia' ? '—' : t12(b.from).split(' ')[0]) + '</div><div class="ln"></div>'
        + '<div class="card" style="border-left-color:var(--muted2)"><div><div class="c">' + label + ' · ' + esc(who) + '</div><div class="s">' + when + ' · nadie puede agendar</div></div></div></div>' });
    });
    dayList.forEach((a) => {
      rows.push({ m: minutes(a.start), html: '<div class="ap"><div class="tm">' + t12(a.start).split(' ')[0] + '<small>' + (minutes(a.start) >= 720 ? 'p.m.' : 'a.m.') + '</small></div><div class="ln"></div>' + apptCard(a) + '</div>' });
    });
    rows.sort((a, b) => a.m - b.m);
    const rel = date === todayISO() ? 'Hoy' : (date === addDays(todayISO(), 1) ? 'Mañana' : cap(DOW_L[dow(date)]));
    const d = date.split('-');
    body = '<div data-tour="agenda-day"><div class="hd-row"><div><div class="eyebrow">' + rel + '</div><h1 class="h1" style="font-size:26px">' + cap(DOW_L[dow(date)]) + ' ' + Number(d[2]) + '<br>de ' + MON[Number(d[1]) - 1] + '</h1></div>'
      + '<div class="datenav">'+(date!==todayISO()?'<button type="button" class="today-jump" data-today>Hoy</button>':'')+'<button type="button" data-shift="-1" aria-label="Día anterior">' + ic('caret-left', 16) + '</button>'
      + '<button type="button" data-shift="1" aria-label="Día siguiente">' + ic('caret-right', 16) + '</button></div></div>'
      + '<div class="oacts"><button type="button" class="btn primary sm" data-new data-tour="new-appt" data-testid="new-appt" data-check-visible="1"' + (ro() ? ' disabled' : '') + '>' + ic('plus', 18) + esc(v().newAppointment) + '</button>'
      + (mod('sinCita') ? '<button type="button" class="btn outline sm" data-walk data-testid="walkin" data-check-visible="1"' + (ro() ? ' disabled' : '') + '>' + ic('clock-user', 18) + esc(v().walkInShort) + '</button>' : '<span></span>')
      + '</div>'
      + (state.exampleLoaded ? '<p class="example-flag" style="margin-top:12px">' + ic('info', 14) + ' Hay datos de ejemplo. No son clientes reales.</p>' : '')
      + '<div class="stats"><div class="st dark"><div class="k">' + ic('coins', 14) + ' Estimado</div><div class="v">' + money(income) + '</div><div class="s">Citas del día</div></div>'
      + '<div class="st"><div class="k">' + ic('calendar-check', 14) + ' Citas</div><div class="v">' + live.length + '</div><div class="s">no canceladas</div></div>'
      + '<div class="st staff-stat"><div class="k">' + ic('users', 14) + ' ' + esc(soloOne && people[0] ? people[0].name : v().staffMany) + '</div><div class="v">' + people.length + '</div><div class="s">' + (people.length === 1 ? 'activo' : 'activos') + '</div></div></div>'
      + (data.kind==='supabase'&&data.absenceList?'<button type="button" class="btn outline sm abs-entry" data-owner-absence>'+ic('calendar-x',18)+'Gestionar ausencias</button>':'')
      + view + filters
      + (rows.length ? '<div class="tl" data-tour="appt-card" style="margin-top:12px">' + rows.map((r) => r.html).join('') + '</div>'
        : '<div class="empty with-mascot" data-testid="empty-day">' + mascotHtml(76, 'mascot-empty', 'poses/general-cafe-laptop.webp')
          + '<p>' + (date === todayISO() ? 'Todavía no hay citas hoy' : 'Sin citas este día.') + '</p></div>')
      + '</div>';
  }
  return shell('<div class="pad">' + body + '</div>', { tab: 'agenda' });
}

function readForm() {
  const d = ui.draft;
  if (!d) return;
  const n = document.getElementById('c-name');
  if (!n) return;
  d.clientName = n.value;
  d.whatsapp = document.getElementById('c-phone').value;
  d.clientEmail = document.getElementById('c-email')?.value || '';
  d.notes = document.getElementById('c-notes').value;
}

function updateBookingForm(show=false){
  const form=ui?.screen==='form',walk=ui?.screen==='sincita';
  if(!form&&!walk)return;
  const prefix=form?'c-':'wi-',n=document.getElementById(prefix+'name'),p=document.getElementById(prefix+'phone'),e=document.getElementById(prefix+'email');
  if(!n||!p||!e)return;
  const errs=contactErrors(n.value,p.value,e.value,{optional:walk||ui.draft?.source==='sincita',emailOptional:walk||ui.draft?.source!=='linea'||!!ui.draft?.id&&!ui.draft?.originalEmail,existingPhone:!!ui.draft?.id&&!ui.draft?.originalPhone});
  for(const [key,input] of [['name',n],['phone',p],['email',e]])fieldFeedback(input,errs[key],show);
  const button=document.querySelector(form?'[data-save-appt]':'[data-save-walk]');
  if(button&&!saving)button.disabled=!!(reloadRequired||ro()||Object.values(errs).some(Boolean)||(form?(!ui.draft.start):!ownerWalkSpot(ui.walk,durationFor(state,ui.walk.serviceId,45))));
}
function updateClientSearch(){
 const q=document.getElementById('c-search'),list=document.getElementById('c-results');if(!q||!list)return;
 const term=q.value.trim().toLocaleLowerCase('es');
 const found=term?(state.clients||[]).filter(c=>c.name.toLocaleLowerCase('es').includes(term)||(digits(term)&&digits(c.whatsapp).includes(digits(term)))).slice(0,8):[];
 list.innerHTML=found.map(c=>'<button type="button" class="row" data-book-client="'+esc(c.id)+'"><span class="t"><b>'+esc(c.name)+'</b><small>'+esc(c.whatsapp||'')+'</small></span></button>').join('')+(term&&!found.length?'<p class="helper">No encontramos clientes. Puedes registrar uno nuevo.</p>':'');
}
function selectBookingClient(id){
 readForm();const c=state.clients.find(x=>x.id===id);ui.draft.clientId=c?c.id:'';
 if(c){ui.draft.clientName=c.name;ui.draft.whatsapp=c.whatsapp||'';ui.draft.clientEmail=(state.appointments||[]).filter(a=>a.clientId===c.id&&a.clientEmail).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0]?.clientEmail||'';}
 else{ui.draft.clientName='';ui.draft.whatsapp='';ui.draft.clientEmail='';}
 render();
}
function showCreated(made){
 if(!made)return;
 ui.draft=made.id;ui.date=todayISO();ui.back='agenda';ui.screen='detail';ui.created=true;ui.mailResult=made.clientEmail?'Enviando confirmación por correo…':'No se registró correo.';
 render();
 if(made.clientEmail&&data.sendCitaConfirmacion){
   const target=made.id;Promise.resolve(data.sendCitaConfirmacion(made.code)).then(result=>{
     if(ui?.draft===target&&ui.created){ui.mailResult=mailStatus(result);const status=document.getElementById('booking-email-status');if(status)status.textContent=ui.mailResult;}
   }).catch(()=>{if(ui?.draft===target&&ui.created){ui.mailResult=mailStatus(null);const status=document.getElementById('booking-email-status');if(status)status.textContent=ui.mailResult;}});
 }else if(made.clientEmail){ui.mailResult=mailStatus(null);const status=document.getElementById('booking-email-status');if(status)status.textContent=ui.mailResult;}
}
function screenForm() {
  const d = ui.draft;
  const dur = durationFor(state, d.serviceId, d.durationMin || 45);
  const end = d.start ? addMinutes(d.start, dur) : '';
  const services = activeServices(state);
  const people = activeStaff(state);
  const svcBtns = services.map((s) => '<button type="button" class="row' + (d.serviceId === s.id ? ' on' : '') + '" data-pick-svc="' + s.id + '" data-duration="' + s.durationMin + '"><span class="t"><span class="n">' + esc(s.name) + '</span><span class="d">' + durTxt(s.durationMin) + '</span></span><span class="p">' + money(s.price) + '</span></button>').join('');
  const staffBtns = people.map((p) => '<button type="button" class="chip' + (d.staffId === p.id ? ' on' : '') + '" data-pick-staff="' + p.id + '">' + esc(firstName(p.name)) + '</button>').join('');
  const days = [];
  for (let i = 0; i < 10; i++) days.push(addDays(todayISO(), i));
  if (days.indexOf(d.date) < 0) days.unshift(d.date);
  const dayBtns = days.map((ds) => '<button type="button" class="day' + (d.date === ds ? ' on' : '') + '" data-pick-date="' + ds + '" data-testid="pick-date"><span class="w">' + DOW_S[dow(ds)] + '</span><span class="n">' + Number(ds.slice(8)) + '</span></button>').join('');
  const slotData = listSlots(d);
  const slotBtns = slotData.map((s) => '<button type="button" class="slot' + (d.start === s.start && s.free ? ' on' : '') + '" data-pick-slot="' + s.start + '" data-testid="pick-slot" data-start="' + s.start + '" data-end="' + s.end + '"' + (s.free ? '' : ' disabled') + '>' + t12(s.start) + '</button>').join('');

  const action = '<div class="actionbar"><div class="sum"><span data-testid="appt-end" data-end="' + esc(end) + '" data-duration="' + dur + '">'
    + (end ? 'Termina a las ' + t12(end) : 'Elige una hora') + '</span><b>' + durTxt(dur) + '</b></div>'
    + '<button type="button" class="btn primary" data-save-appt data-testid="save-appt" data-check-visible="1" disabled>' + ic('check', 18) + (d.id?'Guardar cambio':'Generar cita') + '</button></div>';
  return shell('<div class="pad"><div class="eyebrow">' + (d.id ? 'Cambiar horario' : esc(v().newAppointment)) + '</div>'
    + '<h1 class="h1" style="font-size:28px;margin-top:6px">' + (d.id ? 'La salida se calcula sola' : 'Aparta el horario') + '</h1>'
    + '<p class="sub">La hora de fin sale de la duración del servicio. No se teclea a mano.</p>'
    + '<div class="form"><div class="f"><label for="c-search">Buscar cliente</label><div class="inp"><input id="c-search" autocomplete="off" placeholder="Nombre o teléfono"></div><div id="c-results" class="list"></div><button type="button" class="btn outline sm" data-book-client="">Registrar nuevo cliente</button></div>'
    + '<div class="f2"><div class="f"><label for="c-name">Nombre</label><div class="inp"><input id="c-name" data-testid="appt-name" value="' + esc(d.clientName) + '" placeholder="Nombre"></div></div>'
    + '<div class="f"><label for="c-phone"><i>WhatsApp</i></label><div class="inp"><input id="c-phone" data-testid="appt-phone" inputmode="numeric" value="' + esc(d.whatsapp) + '" placeholder="10 dígitos"></div></div></div>'
    + '<div class="f"><label for="c-email">Correo electrónico'+(d.source==='linea'?'':' (opcional)')+'</label><div class="inp"><input id="c-email" type="email" autocomplete="email" value="' + esc(d.clientEmail || '') + '" placeholder="nombre@correo.com"></div></div>'
    + '<div class="f"><label for="c-notes">Notas</label><div class="inp"><input id="c-notes" value="' + esc(d.notes || '') + '" placeholder="Opcional"></div></div></div>'
    + '<div class="sec"><h3>Servicio</h3></div><div class="list">' + svcBtns + '</div>'
    + '<div class="sec"><h3>' + esc(v().staffOne) + '</h3></div><div class="chips">' + staffBtns + '</div>'
    + '<div class="sec"><h3>Día</h3></div><div class="days">' + dayBtns + '</div>'
    + '<div class="sec"><h3>Hora de inicio</h3></div>'
    + (!d.id&&canBookException()?'<button type="button" class="btn outline sm" data-exception-toggle>'+ (d.exceptional?'Volver a horario habitual':'Horario excepcional')+'</button>':'')
    + (d.exceptional?'<p class="note" style="background:#fcf0d7;color:#805100">Fuera del horario comercial. El horario público no cambia.</p>':'')
    + (nearStartText(d.date,d.start)?'<p class="note">'+ic('clock',16)+'<span>'+esc(nearStartText(d.date,d.start))+' Confirma que el cliente pueda llegar a tiempo.</span></p>':'')
    + (slotBtns ? '<div class="slots">' + slotBtns + '</div>' : '<div class="empty">Este día está cerrado o no hay hueco para este servicio.</div>')
    + '<p class="err" id="err" hidden></p></div>', { sub: d.id ? 'Cambiar cita' : v().newAppointment, action, tab: 'agenda' });
}

function canBookException(){return data.kind==='supabase'&&typeof data.team?.bookException==='function';}
function ownerWalkSpot(w,dur){
 if(!w.exceptional)return nextWalkin(state,w.staffId,dur);
 const now=cityClock(),start=hhmm(now.minute),staffId=exceptionalOwnerStaff(state,w.staffId,now.date,start,dur);
 return staffId?{date:now.date,start,end:addMinutes(start,dur),staffId}:null;
}
function listSlots(d) {
  const dur = durationFor(state, d.serviceId, d.durationMin || 45);
  if(d.exceptional&&!d.id&&canBookException()){
   const now=cityClock();if(d.date<now.date)return [];
   return Array.from({length:96},(_,i)=>i*15).filter(t=>d.date!==now.date||t>now.minute).filter(t=>!!exceptionalOwnerStaff(state,d.staffId,d.date,hhmm(t),dur)).map(t=>({start:hhmm(t),end:hhmm(t+dur),free:true}));
  }
  const sched = daySchedule(state.business, d.date);
  if (sched.closed || !d.staffId) return [];
  const out = [];
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  for (let t = sched.openMin; t + dur <= sched.closeMin; t += 15) {
    const start = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
    const end = addMinutes(start, dur);
    const past = d.date < todayISO() || (d.date === todayISO() && t <= nowMin);
    const free = (!past || start === d.start) && staffFree(state, d.staffId, d.date, start, dur, d.id);
    out.push({ start, end, free });
  }
  return out;
}

function screenDetail() {
  const a = (state.appointments || []).find((x) => x.id === ui.draft);
  if (!a){ui.screen='agenda';ui.back='agenda';return screenAgenda();}
  const ended=appointmentTimeEnded(a.date,a.end,a.status);
  const manage = citaUrl(a.code);
  const confirmHref = a.whatsapp ? waHref(a.whatsapp, msgConfirm(state.business, a, a.serviceName, a.staffName, manage)) : '';
  return shell('<div class="pad">' + (ui.changed?'<div class="booking-success">'+ic('check',22)+' Cita actualizada</div><p class="note" role="status" id="booking-update-mail">'+esc(ui.updateMail||'')+'</p>':'') + (ui.created?'<div class="booking-success">'+ic('check',22)+' Cita generada</div><p class="note" id="booking-email-status" role="status">'+esc(ui.mailResult)+'</p>':'') + '<div class="eyebrow">Cita ' + esc(appointmentReference(a)||'') + '</div><h1 class="h1" style="font-size:28px;margin-top:6px">' + esc(a.clientName) + '</h1>'
    + '<div class="ticket"><div class="hd"><b>' + esc(a.serviceName) + '</b><span class="price">' + money(a.price) + '</span></div><div class="dl">'
    + '<div class="r"><span class="k">Día</span><span class="v">' + esc(cap(longDate(a.date))) + '</span></div>'
    + '<div class="r"><span class="k">Hora</span><span class="v" data-testid="detail-end" data-start="' + a.start + '" data-end="' + a.end + '" data-duration="' + a.durationMin + '">' + t12(a.start) + ' a ' + t12(a.end) + '</span></div>'
    + '<div class="r"><span class="k">' + esc(v().staffOne) + '</span><span class="v">' + esc(a.staffName) + '</span></div>'
    + '<div class="r"><span class="k"><i>WhatsApp</i></span><span class="v">' + (a.whatsapp ? '+52 ' + esc(phonePretty(a.whatsapp)) : 'Sin número') + '</span></div>'
    + '<div class="r"><span class="k">Estado</span><span class="v">' + (a.status === 'cancelada' ? 'Cancelada' : ended ? 'Horario transcurrido' : 'Confirmada') + (a.source === 'sincita' ? ' · sin cita' : '') + '</span></div>'
    + '</div></div>'
    + (a.notes ? '<p class="note">' + esc(a.notes) + '</p>' : '')
    + '<div class="btn-row" data-tour="appt-actions">'
    + (confirmHref && a.status !== 'cancelada' && !ended ? '<a class="btn primary" data-tour="wa-confirm" data-testid="wa-confirm" href="' + esc(confirmHref) + '" target="_blank" rel="noopener">' + ic('whatsapp-logo', 18) + 'Mandar confirmación</a>' : '')
    + (a.status !== 'cancelada' && !ended ? '<button type="button" class="btn outline" data-edit="' + a.id + '" data-testid="edit-appt"' + (ro() ? ' disabled' : '') + '>' + ic('arrows-clockwise', 18) + 'Cambiar horario</button>' : '')
    + (a.status !== 'cancelada' && !ended ? '<button type="button" class="btn danger" data-ask-cancel="' + a.id + '" data-testid="cancel-appt"' + (ro() ? ' disabled' : '') + '>' + ic('x-circle', 18) + esc(v().cancelAppointment) + '</button>' : '')
    + (ended&&!ro()?'<button type="button" class="btn primary" data-rebook="'+a.id+'">'+ic('calendar',18)+' Agendar otra cita</button>':'')
    + (ui.created||ui.changed?'<button type="button" class="btn primary" data-close-created>Cerrar</button>':'') + '</div></div>', { sub: 'Detalle', tab: 'agenda' });
}

function screenWalk() {
  const w = ui.walk;
  const services = activeServices(state);
  const people = activeStaff(state);
  const dur = durationFor(state, w.serviceId, 45);
  const soloOne = people.length <= 1 || state.business.plan === 'solo';
  if (soloOne && people[0]) w.staffId = people[0].id;
  const spot = ownerWalkSpot(w,dur);
  const staffBtns = (soloOne ? people : [{ id: 'any', name: 'Quien esté libre' }].concat(people)).map((p) => '<button type="button" class="bb' + (w.staffId === p.id ? ' on' : '') + '" data-wi-staff="' + p.id + '"><div class="n">' + esc(p.name) + '</div></button>').join('');
  const svcBtns = services.map((s) => '<button type="button" class="row' + (w.serviceId === s.id ? ' on' : '') + '" data-wi-svc="' + s.id + '"><span class="t"><span class="n">' + esc(s.name) + '</span><span class="d">' + durTxt(s.durationMin) + '</span></span><span class="p">' + money(s.price) + '</span></button>').join('');
  const preview = spot
    ? '<div class="endline" data-testid="walkin-slot" data-start="' + spot.start + '" data-end="' + spot.end + '" data-staff="' + spot.staffId + '">Se aparta de <b>' + t12(spot.start) + '</b> a <b>' + t12(spot.end) + '</b> con ' + esc((staffById(state, spot.staffId) || {}).name || '') + '. Nadie más puede agendar ese hueco.</div>'
    : '<div class="empty" data-testid="walkin-slot">Hoy ya no hay un hueco libre para este servicio.</div>';
  const action = '<div class="actionbar"><button type="button" class="btn primary" data-save-walk data-testid="walkin-save" data-check-visible="1"' + (spot && !ro() ? '' : ' disabled') + '>' + ic('check', 18) + esc(v().walkInShort === 'Sin cita' ? 'Anotar en la agenda' : v().walkInShort) + '</button></div>';
  return shell('<div class="pad"><div class="eyebrow">' + esc(v().walkInShort) + '</div><h1 class="h1" style="font-size:28px;margin-top:6px">' + esc(v().walkInTitle) + '</h1>'
    + '<p class="sub">' + esc(v().walkInHelp) + '</p>'
    + '<div class="sec"><h3>¿Quién atiende?</h3></div><div class="staffs">' + staffBtns + '</div>'
    + '<div class="sec"><h3>Servicio</h3></div><div class="list">' + svcBtns + '</div>'
    + (canBookException()?'<button type="button" class="btn outline sm" data-walk-exception>'+ (w.exceptional?'Volver a horario habitual':'Registrar atención fuera de horario')+'</button>':'')
    + (w.exceptional?'<p class="note" style="background:#fcf0d7;color:#805100">Se utilizará la hora actual. El horario público no cambia.</p>':'')
    + preview
    + '<div class="form"><div class="f"><label for="wi-name">Nombre (opcional)</label><div class="inp"><input id="wi-name" data-testid="walkin-name" value="' + esc(w.name) + '" placeholder="Nombre"></div></div>'
    + '<div class="f"><label for="wi-phone"><i>WhatsApp</i> (opcional)</label><div class="inp"><span class="pre">+52</span><input id="wi-phone" data-testid="walkin-phone" inputmode="numeric" value="' + esc(w.phone) + '" placeholder="222 000 0000"></div></div><div class="f"><label for="wi-email">Correo (opcional)</label><div class="inp"><input type="email" id="wi-email" value="' + esc(w.email||'') + '" placeholder="nombre@correo.com"></div></div></div>'
    + '<p class="err" id="err" hidden></p></div>', { sub: v().walkInTitle, action, tab: 'agenda' });
}

function screenResumen() {
  return shell('<div class="pad stats-page" data-tour="stats">'+renderStatistics(state,ui,todayISO(),onlineStats()?statsEntry():undefined)+'</div>', {tab:'resumen'});
}

function businessRow(icon,title,desc,screen) {
  return '<button type="button" class="setr" data-go="'+screen+'"><span class="si">'+ic(icon,18)+'</span><span class="t"><b>'+esc(title)+'</b><small>'+esc(desc)+'</small></span>'+ic('caret-right',16,'var(--muted2)')+'</button>';
}
function screenNegocio() {
  const s=onlineStats()?statsEntry()?.report:reportFor(state,{statsPeriod:'month'},todayISO());
  return shell('<div class="pad"><div class="stats-heading"><h1 class="h1" style="font-size:28px">Mi negocio</h1><button type="button" class="stats-account" data-go="ajustes" aria-label="Configuración">'+ic('sliders-horizontal',24)+'</button></div>'
    + '<div data-tour="month-stats"><p class="sub">Este mes · '+esc(state.business.name)+'</p>'+(s?statCards(s)+(s.count===0?'<p class="sub">Aún no hay citas confirmadas este mes.</p>':''):statsRemoteMessage(statsEntry()))+(!onlineStats()&&(state.appointments||[]).length>=1000?'<p class="note">Historial posiblemente incompleto. Cifras parciales.</p>':'')+'</div>'
    + '<div class="setl">'+(state.business.plan==='pro'&&data.kind==='supabase'?businessRow('chart-bar','Resumen global','Compara tus sucursales','proDashboard')+businessRow('storefront','Sucursales','Administra tus ubicaciones','proSucursales'):'') +businessRow('user','Mi cuenta','Sesión y plan','cuenta')+businessRow('info','Ayuda','Cómo usar tu agenda','ayuda')+'</div>'
    + '<div class="linkbox" data-tour="booking-link"><div class="k">Liga para clientes</div><div class="u" data-testid="public-link">'+esc(bookUrl())+'</div><button type="button" class="btn outline sm" data-tour="copy-link" data-copy="'+esc(bookUrl())+'">'+ic('link',16)+'Copiar liga</button></div><a class="btn primary" target="_blank" rel="noopener" href="'+esc(bookUrl())+'">'+ic('eye',18)+'Ver página como cliente</a></div>',{tab:'negocio'});
}
function screenCuenta() {
  const plan=getPlan(state.business.plan);
  return shell('<div class="pad"><div class="row">'+roleAvatar('owner',null,48)+'<div><b>Dueño</b><p class="sub">'+esc(accountEmail||'Cuenta local')+'</p></div></div><div class="hcard"><div class="hh">Plan '+planNameHtml(plan)+'</div><p class="sub">'+esc(plan.summary)+'</p></div>'
    +(canSelectBusiness?'<button type="button" class="btn outline" data-team-switch-owner>Cambiar negocio</button>':'')
    +(data.passkeysConfigured?'<a class="btn outline" href="/app/login/?security=1&amp;return='+encodeURIComponent(location.pathname+location.search)+'">Seguridad · Llaves de acceso</a>':'')
    +(data.kind==='supabase'?'<button type="button" class="btn outline" data-sign-out data-testid="sign-out">Cerrar sesión</button>':'')+'</div>',{sub:'Mi cuenta',tab:'negocio'});
}
function tourContext() {
  return {
    role: 'owner',
    plan: state && state.business ? state.business.plan : 'solo',
    surface: 'owner',
    online: data.kind === 'supabase',
    userId: accountUserId || 'local',
    businessId: state && state.business ? state.business.id : 'negocio',
    hasAppointments: Boolean(state && (state.appointments || []).some((a) => a.status !== 'cancelada')),
  };
}
function ensureTourHost() {
  if (tourHost) return tourHost;
  tourHost = createTourHost({
    getContext: tourContext,
    navigate: async (step) => {
      if (!step || !ui) return;
      if (step.screen === 'detail') return;
      if (ui.screen !== step.screen) {
        ui.screen = step.screen;
        if (step.screen === 'agenda') ui.mode = 'day';
        render();
      }
    },
    openFirstAppointment: async () => {
      const live = (state.appointments || []).filter((a) => a.status !== 'cancelada')
        .slice().sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1));
      const pick = live.find((a) => a.date === todayISO()) || live[0];
      if (!pick) return;
      if (ui.screen === 'detail' && ui.draft === pick.id) return;
      ui.draft = pick.id;
      ui.back = 'agenda';
      ui.date = pick.date;
      ui.screen = 'detail';
      render();
    },
    onStop: () => { if (ui && ui.screen === 'ayuda') render(); },
  });
  return tourHost;
}
function screenAyuda() {
  const tours = ensureTourHost().helpHtml();
  return shell('<div class="pad">' + tours
    + '<div class="chart"><h3>Reportar un problema</h3><p class="sub">Envíanos un reporte técnico desde Temporu.</p><button type="button" class="btn outline" data-report-problem="agenda">Reportar un problema</button></div><div class="chart"><h3>Contacto directo</h3><p class="sub">¿Tienes dudas sobre tu agenda? Escríbenos directo.</p><div class="btn-row"><a class="btn primary" href="https://wa.me/525669281878" target="_blank" rel="noopener">'+ic('whatsapp-logo',18)+'Escribir por WhatsApp</a><a class="btn outline" href="mailto:hola@temporu.com">hola@temporu.com</a></div></div><div class="chart"><h3>Próximamente</h3><p class="sub">Aquí encontrarás preguntas frecuentes y guías paso a paso para aprovechar mejor tu agenda.</p></div></div>',{sub:'Ayuda',tab:'negocio'});
}
function dueClients() {
  const today = todayISO();
  return (state.clients || []).filter((c) => {
    const upcoming = (state.appointments || []).some((a) => a.clientId === c.id && a.status !== 'cancelada' && a.date >= today);
    if (upcoming) return false;
    const past = (state.appointments || []).filter((a) => a.clientId === c.id && a.status !== 'cancelada' && a.date < today);
    if (!past.length) return false;
    past.sort((a, b) => (a.date < b.date ? 1 : -1));
    const weeks = c.freqWeeks || giro.returnWeeks;
    return diffDays(today, past[0].date) >= weeks * 7;
  });
}

function screenAvisos() {
  const manana = addDays(todayISO(), 1);
  const list = (state.appointments || []).filter((a) => a.date === manana && a.status !== 'cancelada').sort((a, b) => minutes(a.start) - minutes(b.start));
  const seg = '<div class="segm"><button type="button" data-seg="manana" class="' + (ui.seg !== 'toca' ? 'on' : '') + '">Mañana</button>'
    + (mod('yaTeToca') ? '<button type="button" data-seg="toca" class="' + (ui.seg === 'toca' ? 'on' : '') + '" data-testid="seg-toca">' + esc(v().dueTitle) + '</button>' : '')
    + '</div>';
  let body = '';
  if (ui.seg === 'toca' && mod('yaTeToca')) {
    const due = dueClients();
    body = '<p class="sub">Según su ritmo de visitas, ya les toca regresar y no tienen cita próxima.</p>'
      + (due.map((c) => {
        const href = waHref(c.whatsapp, msgDue(state.business, c, giro, bookUrl()));
        return '<div class="due-r"><button type="button" class="i" data-client="' + c.id + '" style="display:flex;gap:10px;align-items:center;text-align:left"><span class="av" style="width:40px;height:40px">' + esc(initials(c.name)) + '</span><span><span class="n">' + esc(c.name) + '</span><span class="s">' + esc(v().dueOne) + '</span></span></button>'
          + '<a class="rbtn" data-testid="wa-due" href="' + esc(href) + '" target="_blank" rel="noopener">' + ic('whatsapp-logo', 16) + '<span>Avisar</span></a></div>';
      }).join('') || '<div class="empty">Nadie está atrasado.</div>');
  } else {
    const auto = getPlan(state.business.plan).autoReminders === 'proximamente'
      ? '<p class="note">' + ic('bell', 16) + '<span>Los recordatorios automáticos van <i>próximamente</i> en el plan <i>Pro</i>. Hoy se mandan con un toque, por tu <i>WhatsApp</i>.</span></p>'
      : '<p class="sub">Cada botón abre <i>WhatsApp</i> con el mensaje ya escrito.</p>';
    body = auto + (list.map((a) => {
      const href = a.whatsapp ? waHref(a.whatsapp, msgReminder(state.business, a, a.serviceName, a.staffName, citaUrl(a.code))) : waHref('', msgReminder(state.business, a, a.serviceName, a.staffName, citaUrl(a.code)));
      const sent = !!a.reminderSentAt;
      return '<div class="rem"><div class="i"><div class="n">' + t12(a.start) + ' · ' + esc(a.clientName) + '</div><div class="s">' + esc(a.serviceName) + ' · ' + esc(firstName(a.staffName)) + '</div></div>'
        + '<a class="snd' + (sent ? ' done' : '') + '" data-rem="' + a.id + '" href="' + esc(href) + '" target="_blank" rel="noopener">' + ic(sent ? 'checks' : 'whatsapp-logo', 16) + '<span>' + (sent ? 'Enviado' : 'Recordatorio') + '</span></a></div>';
    }).join('') || '<div class="empty">Mañana no hay citas.</div>');
  }
  return shell('<div class="pad"><div class="hello">' + mascotHtml(60, 'mascot-avisos', 'poses/general-avisos.webp')
    + '<div class="copy"><div class="eyebrow">' + esc(v().remindersTitle) + '</div><h1 class="h1" style="font-size:28px;margin-top:6px">' + (ui.seg === 'toca' ? esc(v().dueTitle) : 'Citas de mañana') + '</h1></div></div>'
    + seg + body + '</div>', { tab: 'avisos' });
}

function screenClientes() {
  const q = ui.query.trim().toLowerCase();
  const list = (state.clients || []).filter((c) => !q || c.name.toLowerCase().indexOf(q) >= 0 || String(c.whatsapp || '').indexOf(q) >= 0)
    .slice().sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const dueIds = {};
  dueClients().forEach((c) => { dueIds[c.id] = 1; });
  const rows = list.map((c) => '<button type="button" class="cl" data-client="' + c.id + '"><span class="av" style="width:42px;height:42px">' + esc(initials(c.name)) + '</span><span class="i"><span class="n">' + esc(c.name) + (dueIds[c.id] ? '<span class="pill">' + esc(v().dueOne) + '</span>' : '') + (c.example ? '<span class="pill">Ejemplo</span>' : '') + '</span><span class="s">' + (c.whatsapp ? esc(phonePretty(c.whatsapp)) : 'Sin WhatsApp') + '</span></span>' + ic('caret-right', 16, 'var(--muted2)') + '</button>').join('');
  return shell('<div class="pad"><div class="eyebrow">' + esc(v().clientMany) + '</div><h1 class="h1" style="font-size:28px;margin-top:6px">' + list.length + '</h1>'
    + '<label class="search">' + ic('magnifying-glass', 18) + '<input id="cq" data-testid="client-search" placeholder="Buscar" value="' + esc(ui.query) + '"></label>'
    + '<div>' + (rows || (!q && !(state.clients || []).length
      ? '<div class="empty with-mascot" data-testid="empty-clients">' + mascotHtml(72, 'mascot-clients', 'poses/general-libro.webp') + '<p>Todavía no hay ' + esc(v().clientMany.toLowerCase()) + '.</p></div>'
      : '<div class="empty">Nadie coincide con esa búsqueda.</div>')) + '</div></div>', { tab: 'clientes' });
}

function screenFicha() {
  const c = (state.clients || []).find((x) => x.id === ui.clientId);
  if (!c) return screenClientes();
  const hist = (state.appointments || []).filter((a) => a.clientId === c.id).slice().sort((a, b) => (a.date + a.start < b.date + b.start ? 1 : -1));
  const rows = hist.map((a) => '<div class="sr"><span><b>' + esc(a.serviceName) + '</b><br><span class="s">' + esc(shortish(a)) + (a.status === 'cancelada' ? ' · cancelada' : '') + '</span></span><b>' + money(a.price) + '</b></div>').join('');
  const due = dueClients().some((x) => x.id === c.id);
  const href = waHref(c.whatsapp, msgDue(state.business, c, giro, bookUrl()));
  return shell('<div class="pad"><h1 class="h1" style="font-size:28px">' + esc(c.name) + '</h1>'
    + '<p class="sub">' + (c.whatsapp ? '+52 ' + esc(phonePretty(c.whatsapp)) : 'Sin WhatsApp') + (c.example ? ' · dato de ejemplo' : '') + '</p>'
    + (due ? '<div class="ticket" style="background:var(--ink);color:#fff"><b>' + esc(v().dueOne) + '</b><p class="sub" style="color:var(--on-ink2)">Hace rato que no viene y no tiene cita próxima.</p>'
      + '<a class="btn outline" style="margin-top:10px;background:#fff" href="' + esc(href) + '" target="_blank" rel="noopener">' + ic('whatsapp-logo', 18) + 'Avisar por <i>WhatsApp</i></a></div>' : '')
    + '<div class="sec"><h3>' + esc(v().notesTitle) + '</h3></div>'
    + '<div class="form"><div class="f"><div class="inp"><textarea id="c-notes" data-testid="client-notes"' + (ro() ? ' disabled' : '') + '>' + esc(c.notes || '') + '</textarea></div></div></div>'
    + '<button type="button" class="btn outline" style="margin-top:10px" data-save-notes' + (ro() ? ' disabled' : '') + '>Guardar notas</button>'
    + '<div class="sec"><h3>Historial</h3></div><div class="chart">' + (rows || '<p class="sub">Sin visitas todavía.</p>') + '</div></div>', { sub: v().clientOne, tab: 'clientes' });
}

function shortish(a) {
  return cap(DOW_L[dow(a.date)]) + ' ' + Number(a.date.slice(8)) + ' · ' + t12(a.start);
}

function screenServicios() {
  const groups = {};
  (state.services || []).forEach((s) => {
    const k = s.category || 'General';
    if (!groups[k]) groups[k] = [];
    groups[k].push(s);
  });
  let html = '';
  Object.keys(groups).forEach((k) => {
    html += '<div class="sec"><h3>' + esc(k) + '</h3></div><div class="list">';
    groups[k].forEach((s) => {
      html += '<button type="button" class="row" data-svc="' + s.id + '"><span class="ibox">' + ic(s.icon || 'tag', 18) + '</span><span class="t"><span class="n">' + esc(s.name) + (s.active === false ? ' · oculto' : '') + '</span><span class="d">' + durTxt(s.durationMin) + (s.note ? ' · ' + esc(s.note) : '') + '</span></span><span class="p">' + money(s.price) + '</span></button>';
    });
    html += '</div>';
  });
  return shell('<div class="pad"><div class="eyebrow">Servicios</div><h1 class="h1" style="font-size:28px;margin-top:6px">Precios y tiempos</h1>'
    + '<p class="sub">Lo que guardes aquí se ve al momento en la página de citas.</p>' + html
    + '<button type="button" class="btn outline" style="margin-top:14px" data-svc="new"' + (ro() ? ' disabled' : '') + '>' + ic('plus', 18) + 'Agregar servicio</button></div>', { sub: 'Servicios', tab: 'ajustes' });
}

function screenServicio() {
  const isNew = ui.svc === 'new';
  const s = isNew ? { name: '', category: giro.categories[0], price: '', durationMin: 45, note: '', icon: 'sparkle', active: true } : (state.services || []).find((x) => x.id === ui.svc);
  if (!s) return screenServicios();
  return shell('<div class="pad"><h1 class="h1" style="font-size:28px">' + (isNew ? 'Nuevo servicio' : esc(s.name)) + '</h1>'
    + '<div class="form"><div class="f"><label for="sv-name">Nombre</label><div class="inp"><input id="sv-name" value="' + esc(s.name) + '" maxlength="40"></div></div>'
    + '<div class="f2"><div class="f"><label for="sv-price">Precio</label><div class="inp"><span class="pre">$</span><input id="sv-price" inputmode="numeric" value="' + esc(s.price) + '"></div></div>'
    + '<div class="f"><label for="sv-dur">Duración</label><div class="inp"><select id="sv-dur">' + durOptions(s.durationMin) + '</select></div></div></div>'
    + '<div class="f"><label for="sv-cat">Categoría</label><div class="inp"><select id="sv-cat">' + catOptions(giro.categories, s.category) + '</select></div></div>'
    + '<div class="f"><label for="sv-note">Nota</label><div class="inp"><input id="sv-note" value="' + esc(s.note || '') + '" maxlength="40"></div></div></div>'
    + '<p class="err" id="err" hidden></p><div class="btn-row"><button type="button" class="btn primary" data-save-svc' + (ro() ? ' disabled' : '') + '>Guardar</button>'
    + (isNew ? '' : '<button type="button" class="btn danger" data-del-svc' + (ro() ? ' disabled' : '') + '>Quitar servicio</button>')
    + '</div></div>', { sub: 'Servicio', tab: 'ajustes' });
}

function screenStaffHours() {
 const p=staffById(state,ui.staffHoursId);if(!p)return screenEquipo();
 return shell('<div class="pad"><h1 class="h1">'+esc(p.name)+'</h1><p class="sub">Horario y descansos</p>'+staffHoursEditor(p.weeklyHours,state.business.hours)+'<p class="err" id="err" hidden></p><button type="button" class="btn primary" data-save-staff-hours'+(ro()?' disabled':'')+'>Guardar horario</button><button type="button" class="btn outline" data-go="equipo">Volver</button>'+(p.active!==false&&data.absenceList?'<button type="button" class="btn outline" data-staff-vacation>Registrar vacaciones o ausencia</button>':'' )+'</div>',{sub:'Profesional',tab:'ajustes'});
}

function screenEquipo() {
  const plan = getPlan(state.business.plan);
  const active = activeStaff(state).length;
  const room = plan.maxStaff === Infinity ? 'sin límite' : 'hasta ' + plan.maxStaff;
  const rows = (state.staff || []).map((p) => '<div class="row">' + roleAvatar('professional',giro.id,40) + '<span class="t"><span class="n">' + esc(p.name) + '</span><span class="d">' + (/^#[0-9a-f]{6}$/i.test(p.color||'')?'<i class="dot" style="background:'+esc(p.color)+'" aria-hidden="true"></i> ':'') + esc(p.role || v().staffOne) + (p.active === false ? ' · inactivo' : '') + '</span></span>'
    + (data.staffWeeklyHoursSave?'<button type="button" class="btn outline sm" data-edit-staff-hours="'+p.id+'"'+(ro()?' disabled':'')+'>Editar horario</button>':'')
    + (p.active === false
      ? '<button type="button" class="btn outline sm" style="width:auto" data-on-staff="' + p.id + '"' + (ro() ? ' disabled' : '') + '>Activar</button>'
      : '<button type="button" class="xbtn" data-off-staff="' + p.id + '" aria-label="Desactivar"' + (ro() ? ' disabled' : '') + '>' + ic('x', 16) + '</button>')
    + '</div>').join('');
  return shell('<div class="pad"><div class="eyebrow">' + esc(v().teamTitle) + '</div><h1 class="h1" style="font-size:28px;margin-top:6px">' + esc(v().staffMany) + '</h1>'
    + '<p class="sub">Plan ' + planNameHtml(state.business.plan) + ': ' + room + '. Hoy hay ' + active + ' ' + (active === 1 ? 'activa' : 'activas') + '.</p>'
    + '<div class="list" data-tour="staff-list" style="margin-top:12px">' + rows + '</div>'
    + '<div class="form"><div class="f"><label for="st-name">Nueva persona</label><div class="inp"><input id="st-name" data-testid="staff-name" placeholder="Nombre" maxlength="40"' + (ro() ? ' disabled' : '') + '></div></div><div class="f"><label for="st-role">Función</label><div class="inp"><input id="st-role" placeholder="'+esc(giro.defaultStaffRole)+'" maxlength="40"'+(ro()?' disabled':'')+'></div></div></div>'
    + '<button type="button" class="btn outline" style="margin-top:10px" data-add-staff data-testid="add-staff"' + (ro() ? ' disabled' : '') + '>' + ic('plus', 18) + 'Agregar</button>'
    + '<p class="err" id="err" hidden></p></div>', { sub: v().teamTitle, tab: 'ajustes' });
}

function screenBloqueos() {
  if (!ui.blk) ui.blk = { staffId: 'all', kind: 'horas', date: addDays(todayISO(), 1), from: '14:00', to: '15:00' };
  const k = ui.blk;
  const people = activeStaff(state);
  const who = '<button type="button" class="chip' + (k.staffId === 'all' ? ' on' : '') + '" data-bwho="all">Todos</button>'
    + people.map((p) => '<button type="button" class="chip' + (k.staffId === p.id ? ' on' : '') + '" data-bwho="' + p.id + '">' + esc(firstName(p.name)) + '</button>').join('');
  const kinds = [['horas', 'Unas horas'], ['comida', 'Comida diaria'], ['dia', 'Día libre']].map((x) => '<button type="button" class="chip' + (k.kind === x[0] ? ' on' : '') + '" data-bkind="' + x[0] + '">' + x[1] + '</button>').join('');
  const days = [];
  for (let i = 0; i < 10; i++) days.push(addDays(todayISO(), i));
  const dayBtns = days.map((ds) => '<button type="button" class="day' + (k.date === ds ? ' on' : '') + '" data-bdate="' + ds + '"><span class="w">' + DOW_S[dow(ds)] + '</span><span class="n">' + Number(ds.slice(8)) + '</span></button>').join('');
  const list = (state.blocks || []).map((b) => {
    const label = b.kind === 'comida' ? 'Comida' : b.kind === 'dia' ? 'Día libre' : 'Horas';
    const whoN = b.staffId === 'all' ? 'Todo el equipo' : firstName((staffById(state, b.staffId) || {}).name || '');
    const when = b.kind === 'comida' ? 'Todos los días · ' + t12(b.from) + ' a ' + t12(b.to) : b.kind === 'dia' ? cap(longDate(b.date)) : cap(longDate(b.date)) + ' · ' + t12(b.from) + ' a ' + t12(b.to);
    return '<div class="row"><span class="t"><span class="n">' + label + ' · ' + esc(whoN) + (b.example ? ' · ejemplo' : '') + '</span><span class="d">' + when + '</span></span><button type="button" class="xbtn" data-del-block="' + b.id + '" aria-label="Quitar"' + (ro() ? ' disabled' : '') + '>' + ic('x', 16) + '</button></div>';
  }).join('');
  const times = '<div class="f2" style="margin-top:10px"><div class="f"><label for="b-from">Desde</label><div class="inp"><select id="b-from">' + timeOpts(k.from) + '</select></div></div><div class="f"><label for="b-to">Hasta</label><div class="inp"><select id="b-to">' + timeOpts(k.to) + '</select></div></div></div>';
  return shell('<div class="pad"><div class="eyebrow">Bloqueos</div><h1 class="h1" style="font-size:28px;margin-top:6px">Horas que no se agendan</h1>'
    + '<div class="list" style="margin-top:12px">' + (list || '<div class="empty">Sin bloqueos.</div>') + '</div>'
    + '<div class="hcard"><div class="hh">Nuevo bloqueo</div><div class="lb" style="font-size:12px;font-weight:700;margin-bottom:6px">¿Para quién?</div><div class="chips">' + who + '</div>'
    + '<div class="lb" style="font-size:12px;font-weight:700;margin:12px 0 6px">Tipo</div><div class="chips">' + kinds + '</div>'
    + (k.kind === 'comida' ? '' : '<div class="days" style="margin-top:12px">' + dayBtns + '</div>')
    + (k.kind === 'dia' ? '' : times)
    + '<p class="err" id="err" hidden></p>'
    + '<button type="button" class="btn primary" style="margin-top:12px" data-save-block data-testid="save-block"' + (ro() ? ' disabled' : '') + '>Guardar bloqueo</button></div></div>', { sub: 'Bloqueos', tab: 'agenda' });
}

function timeOpts(selected) {
  let html = '';
  for (let m = 8 * 60; m <= 21 * 60; m += 30) {
    const h = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    const t = h + ':' + mm;
    html += '<option value="' + t + '"' + (t === selected ? ' selected' : '') + '>' + t12(t) + '</option>';
  }
  return html;
}

function screenAjustes() {
  const b = state.business;
  ui.place = { address: b.address || '', lat: b.lat == null ? null : b.lat, lng: b.lng == null ? null : b.lng };
  const plan = getPlan(b.plan);
  const hours = [1, 2, 3, 4, 6, 12, 24].map((n) => '<option value="' + n + '"' + (Number(b.cancelHours) === n ? ' selected' : '') + '>' + n + ' horas antes</option>').join('');
  const pro = plan.branches === 'proximamente'
    ? '<p class="note">' + ic('storefront', 16) + '<span>Sucursales: <i>próximamente</i>. Por ahora todo vive en un solo local.</span></p>'
    : '';
  return shell('<div class="pad"><div class="hello">' + mascotHtml(46, 'mascot-settings', 'poses/general-maletin.webp')
    + '<div class="copy"><div class="eyebrow">Configuración</div><h1 class="h1" style="font-size:28px;margin-top:6px">' + esc(b.name) + '</h1></div></div>'
    + '<div class="setl" style="margin-bottom:8px">'
    + '<button type="button" class="setr" data-go="servicios" data-tour="services"><span class="si">' + ic('tag', 18) + '</span><span class="t"><b>Servicios y precios</b><small>' + activeServices(state).length + ' activos</small></span>' + ic('caret-right', 16, 'var(--muted2)') + '</button>'
    + '<button type="button" class="setr" data-go="equipo"><span class="si">' + ic('users', 18) + '</span><span class="t"><b>' + esc(v().teamTitle) + '</b><small>' + activeStaff(state).length + ' ' + esc(v().staffMany.toLowerCase()) + '</small></span>' + ic('caret-right', 16, 'var(--muted2)') + '</button>'
    + (data.kind === 'supabase' ? '<button type="button" class="setr" data-go="'+(state.business.plan==='pro'?'proDashboard':'administradores')+'"><span class="si">' + ic('lock',18) + '</span><span class="t"><b>Administradores y permisos</b><small>Gestiona quién puede administrar tu negocio</small></span>' + ic('caret-right',16,'var(--muted2)') + '</button>' : '')
    + (data.passkeysConfigured ? '<a class="setr" href="/app/login/?security=1&amp;return='+encodeURIComponent(location.pathname+location.search)+'"><span class="si">' + ic('lock',18) + '</span><span class="t"><b>Seguridad</b><small>Llaves de acceso de tu cuenta</small></span>' + ic('caret-right',16,'var(--muted2)') + '</a>' : '')
    + '<button type="button" class="setr" data-go="bloqueos"><span class="si">' + ic('lock', 18) + '</span><span class="t"><b>Bloqueos y descansos</b><small>' + (state.blocks || []).length + ' activos</small></span>' + ic('caret-right', 16, 'var(--muted2)') + '</button>'
    + '</div>'
    + '<div class="linkbox"><div class="k">Liga para clientes</div><div class="u" data-testid="public-link">' + esc(bookUrl()) + '</div>'
    + '<button type="button" class="btn outline sm" data-copy="' + esc(bookUrl()) + '">' + ic('link', 16) + 'Copiar</button></div>'
    + '<div class="hcard"><div class="hh">Plan ' + planNameHtml(plan) + '</div><p class="sub" style="margin-top:0">' + esc(plan.summary) + ' ' + esc(planPriceLine(plan)) + '. Lo cambia quien te instaló la agenda.</p>' + pro + (data.kind==='supabase'&&b.plan!=='pro'?'<div id="pro-commercial-owner"></div>':'') + '</div>'
    + '<div class="form" id="settings-form"><div class="f"><label for="set-name">Nombre</label><div class="inp"><input id="set-name" value="' + esc(b.name) + '"' + (ro() ? ' disabled' : '') + '></div></div>'
    + '<div class="f"><label for="set-wa"><i>WhatsApp</i> del negocio</label><div class="inp"><span class="pre">+52</span><input id="set-wa" inputmode="numeric" value="' + esc(b.whatsapp || '') + '"' + (ro() ? ' disabled' : '') + '></div></div>'
    + '<div class="f"><label for="set-slug">Liga corta</label><div class="inp"><input id="set-slug" value="' + esc(b.slug) + '"' + (ro() ? ' disabled' : '') + '></div></div>'
    + '<div class="f"><label for="set-cancel">Cambios del cliente</label><div class="inp"><select id="set-cancel"' + (ro() ? ' disabled' : '') + '>' + hours + '</select></div></div></div>'
    + (ro() ? placeViewHtml(b) : placeEditorHtml(ui.place))
    + '<div data-tour="hours">' + hoursEditor(b.hours) + '</div>'
    + '<div class="sec"><h3>Color y logo</h3></div>'
    + '<div class="logo-row" data-tour="brand">' + logoMark(64)
    + (data.media?'<button type="button" class="btn outline sm" data-go="imagenes">Logo y foto del local</button>':'<label class="btn outline sm filebtn" style="width:auto;padding:0 14px">Cambiar logo<input id="set-logo" type="file" accept="image/*"' + (ro() ? ' disabled' : '') + '></label>')
    + colorPickerHtml('set-color', b.brandColor || giro.palette.acc, giro.accentChoices, ro()) + '</div>'
    + '<p class="err" id="err" hidden></p>'
    + '<div class="btn-row"><button type="button" class="btn primary" data-save-settings data-testid="save-settings"' + (ro() ? ' disabled' : '') + '>Guardar ajustes</button>'
    + '<button type="button" class="btn outline" data-seed data-testid="seed"' + (ro() ? ' disabled' : '') + '>' + ic('sparkle', 18) + 'Cargar datos de ejemplo</button>'
    + '<button type="button" class="btn danger" data-wipe data-testid="wipe"' + (ro() || data.kind === 'supabase' ? ' disabled' : '') + '>' + ic('trash', 18) + 'Borrar todo</button>'
    + '</div>'
    + (accountEmail ? '<div class="row">'+roleAvatar('owner',null,40)+'<span class="t"><span class="n">Dueño</span><span class="d">'+esc(accountEmail)+'</span></span></div><p class="helper">Los clientes siguen agendando sin cuenta.</p>' : '')
    + '<p class="helper">Los datos de ejemplo son ficticios. ' + (data.kind === 'supabase'
      ? 'Por seguridad, el borrado masivo de datos en línea está deshabilitado.'
      : 'Borrar todo quita citas, clientes y bloqueos. El negocio, los servicios y el equipo se quedan.') + '</p>'
    + '</div>', { sub:'Configuración', tab: 'ajustes' });
}

function render() {
  agendaEpoch++;
  if(mediaDispose){mediaDispose();mediaDispose=null;}
  if(onlineStats()&&['resumen','negocio'].includes(ui.screen))statsLoader.load(statisticsRequest(state,ui,ui.screen));else statsLoader.clear();
  const map = {
    agenda: screenAgenda,
    form: screenForm,
    detail: screenDetail,
    sincita: screenWalk,
    resumen: screenResumen,
    avisos: screenAvisos,
    clientes: screenClientes,
    ficha: screenFicha,
    servicios: screenServicios,
    servicio: screenServicio,
    equipo: screenEquipo,
    staffhours: screenStaffHours,
    bloqueos: screenBloqueos,
    negocio: screenNegocio,
    proDashboard: () => shell('<div class="pad" id="pro-dashboard-root"></div>', {sub:'Resumen global',tab:'negocio'}),
    proSucursales: () => shell('<div class="pad" id="pro-location-root"></div>', {sub:'Sucursales',tab:'negocio'}),
    cuenta: screenCuenta,
    ayuda: screenAyuda,
    ajustes: screenAjustes,
    imagenes: () => shell('<div id="business-media-root"></div>', {sub:'Imágenes',tab:'ajustes'}),
    administradores: () => shell('<div class="pad team-pad admin-access" id="team-owner-root" data-tour="team-access"></div>', {sub:'Administradores y permisos',tab:'ajustes'}),
  };
  const fn = map[ui.screen] || screenAgenda;
  destroyMap();
  document.getElementById('app').innerHTML = fn();
  updateBookingForm();
  if(ui.screen==='proDashboard'&&data.proScope) {
    const root=document.getElementById('pro-dashboard-root'), id=state.business.id;
    data.proScope().then(scope=>{
      if(!root.isConnected)return;
      const entry=scope.find(row=>row.local_id===id&&row.role_name==='owner');
      if(entry){location.assign('/app/?pro='+encodeURIComponent(entry.brand_id)+'&proTab='+ (qs('proBranch')==='1'?'company':'statistics'));}
      else root.textContent='El plan Pro todavía no está activado.';
    }).catch(err=>{if(root.isConnected)root.textContent=err.message;});
  }
  if(ui.screen==='proSucursales'&&data.proScope) mountProLocations(document.getElementById('pro-location-root'),data,state.business.id);
  if(ui.screen==='imagenes'&&data.media){
    const bid=state.business.id;
    mediaDispose=mountBusinessMedia({root:document.getElementById('business-media-root'),media:data.media,bid,legacyLogo:state.business.logoDataUrl,onBack:()=>{ui.screen='ajustes';render();},onChanged:async()=>{const fresh=await data.load(bid);if(fresh&&state.business.id===bid&&ui.screen==='imagenes')state=fresh;}});
  }
  if (ui.screen === 'administradores' && data.kind === 'supabase') {
    mountOwnerTeam(document.getElementById('team-owner-root'),data,state.business.id, {
      allowNew: !ro() && ['barberia','pro'].includes(state.business.plan),
      readOnly: ro(),
    });
  }
  if (ui.screen === 'ajustes') {
    const commercialRoot=document.getElementById('pro-commercial-owner');
    if(commercialRoot)mountCommercialOwner(commercialRoot,data,state.business.id);
    if (ro()) mountPlaceView();
    else mountPlaceEditor(ui.place);
  }
  if (tourHost) tourHost.refresh();
}

function openNew(previous=null) {
  ui.created=false;
  if (!writeOk()) return;
  const svc = activeServices(state)[0];
  const staff = activeStaff(state)[0];
  if (!svc || !staff) { toast('Primero agrega un servicio y una persona en Ajustes.'); return; }
  ui.draft = {
    id: null, clientId: previous?.clientId||'', clientName: previous?.clientName||'', clientEmail: previous?.clientEmail||'', whatsapp: previous?.whatsapp||'', serviceId: svc.id, staffId: staff.id,
    date: ui.date < todayISO() ? todayISO() : ui.date, start: '', notes: '', durationMin: svc.durationMin, price: svc.price, serviceName: svc.name,
  };
  ui.back = 'agenda';
  go('form');
}

function openEdit(id) {
  ui.created=false;ui.changed=false;
  if (!writeOk()) return;
  const a = state.appointments.find((x) => x.id === id);
  if (!a || appointmentTimeEnded(a.date,a.end,a.status)) return;
  ui.draft = {
    id: a.id, source:a.source, originalPhone:a.whatsapp, originalEmail:a.clientEmail||'', clientId: a.clientId, clientName: a.clientName, clientEmail: a.clientEmail || '', whatsapp: a.whatsapp, serviceId: a.serviceId,
    staffId: a.staffId, date: a.date, start: a.start, notes: a.notes || '', durationMin: a.durationMin, price: a.price, serviceName: a.serviceName,
  };
  ui.back = 'detail';
  ui.screen = 'form';
  render();
}

async function saveOwnerException(form,payload,selector){
 if(!canBookException()||!confirm('¿Confirmas la cita fuera del horario comercial a las '+t12(hhmm(payload.startMin))+'? El horario público no cambia.'))return;
 const bid=state.business.id,requestId=form.exceptionRequestId||(form.exceptionRequestId=crypto.randomUUID());
 const input={...payload,bid,requestId,reason:'Atención fuera del horario comercial'};
 saving=true;agendaEpoch++;const finish=pendingButton(document.querySelector(selector),'Generando cita…');
 let saved=null;
 try{saved=await data.team.bookException(input);}catch{/* Reconcile by the request ID; never blindly repeat. */}
 try{
  const fresh=await data.load(bid);if(!fresh)throw Error('No se pudo actualizar');
  state=fresh;const made=state.appointments.find(a=>a.id===requestId&&a.date===input.date&&minutes(a.start)===input.startMin&&a.serviceId===input.serviceId&&a.status==='confirmada');
  if(made&&(!saved||saved.id===requestId)){reloadRequired=false;showCreated(made);return;}
  reloadRequired=true;showErr('No se confirmó la cita excepcional. Actualiza la agenda antes de repetir.');
 }catch{reloadRequired=true;showErr('No pudimos confirmar el resultado. Actualiza la agenda antes de repetir.');}
 finally{saving=false;finish();if(!ui.created)updateBookingForm();}
}
async function saveAppt() {
  if (!writeOk()) return;
  readForm();
  const d = ui.draft;
  const errors=contactErrors(d.clientName,d.whatsapp,d.clientEmail,{optional:d.source==='sincita',emailOptional:d.source!=='linea'||!!d.id&&!d.originalEmail,existingPhone:!!d.id&&!d.originalPhone});
  const error=Object.values(errors).find(Boolean);if(error){showErr(error);return;}
  const email=String(d.clientEmail||'').trim().toLowerCase();
  if (!d.start) { showErr('Elige una hora de inicio.'); return; }
  const dur = durationFor(state, d.serviceId, d.durationMin);
  if(d.exceptional&&!d.id&&canBookException()){
   const staffId=exceptionalOwnerStaff(state,d.staffId,d.date,d.start,dur);
   if(!staffId){showErr('Ese horario excepcional ya no está libre.');return;}
   return saveOwnerException(d,{clientId:d.clientId||null,name:d.clientName.trim(),phone:digits(d.whatsapp),email,serviceId:d.serviceId,staffId,date:d.date,startMin:minutes(d.start),source:'local',notes:d.notes||''},'[data-save-appt]');
  }
  const staffId = assignStaff(state, d.staffId, d.date, d.start, dur, d.id);
  if (!staffId) { showErr('Ese horario ya no está libre.'); return; }
  const end = addMinutes(d.start, dur);
  const svc = serviceById(state, d.serviceId);
  const st = staffById(state, staffId);
  let client = d.clientId ? state.clients.find((c) => c.id === d.clientId) : null;
  if (!client && phoneOk(d.whatsapp)) client = state.clients.find((c) => digits(c.whatsapp) === digits(d.whatsapp));
  if(d.id&&client&&digits(d.originalPhone)!==digits(d.whatsapp)){client=phoneOk(d.whatsapp)?state.clients.find(c=>digits(c.whatsapp)===digits(d.whatsapp)):null;}
  const anonymous=d.source==='sincita'&&!d.clientName.trim()&&!d.whatsapp&&!email;
  if (!client&&!anonymous&&(!d.id||phoneOk(d.whatsapp))) {
    client = { id: uid('cli'), name: d.clientName.trim(), whatsapp: digits(d.whatsapp), notes: '', freqWeeks: giro.returnWeeks, createdAt: new Date().toISOString() };
    state.clients.push(client);
  } else if(client&&!d.id) {
    client.name = d.clientName.trim();
    if (phoneOk(d.whatsapp)) client.whatsapp = digits(d.whatsapp);
  }
  const patch = {
    clientId: client?.id||null,
    clientName: d.clientName.trim()||'Cliente sin cita',
    clientEmail: email,
    whatsapp: digits(d.whatsapp),
    staffId,
    staffName: st ? st.name : '',
    serviceId: svc ? svc.id : d.serviceId,
    serviceName: svc ? svc.name : d.serviceName,
    date: d.date,
    start: d.start,
    end,
    durationMin: dur,
    price: svc ? svc.price : d.price,
    notes: (d.notes || '').trim(),
    updatedAt: new Date().toISOString(),
  };
  let createdCode = '';
  if (d.id) {
    const a = state.appointments.find((x) => x.id === d.id);
    Object.assign(a, patch);
    ui.draft = a.id;
  } else {
    const created = Object.assign({
      id: uid('cit'),
      code: uniqueCode(state.appointments.map((a) => a.code)),
      ...(data.kind==='local'?{referenceCode:makeReferenceCode()}:{}),
      status: 'confirmada',
      source: 'local',
      createdAt: new Date().toISOString(),
    }, patch);
    state.appointments.push(created);
    createdCode = created.code;
    ui.draft = created.id;
  }
  const restore={recoverDraft:{...d},recoverScreen:'form',createdCode,expectedChange:d.id?{id:d.id,fields:{date:patch.date,start:patch.start,staffId:patch.staffId,serviceId:patch.serviceId,clientName:patch.clientName,clientEmail:patch.clientEmail,whatsapp:patch.whatsapp,notes:patch.notes}}:null};
  const finish=pendingButton(document.querySelector('[data-save-appt]'),d.id?'Guardando cambio…':'Generando cita…');
  const ok=await persist(restore);finish();if(!ok){updateBookingForm();return;}
  if (createdCode) {
    const made = state.appointments.find((a) => a.code === createdCode);
    if (made) {showCreated(made);return;}
    toast('Revisa la agenda para confirmar la cita.');ui.screen='agenda';render();return;
  }
  ui.draft=d.id;ui.back='agenda';ui.date=todayISO();ui.mode='day';
  ui.screen = 'detail';ui.changed=true;ui.updateMail=patch.clientEmail?'Solicitando confirmación por correo…':'No se registró correo.';
  if(patch.clientEmail&&data.sendAppointmentUpdate){const id=d.id;void data.sendAppointmentUpdate({business:state.business.id,appointment:id}).then(r=>{if(ui.screen==='detail'&&ui.draft===id&&ui.changed){ui.updateMail=r?.delivered>0?'Correo aceptado por el proveedor.':r?.ok?'No hay nuevo correo pendiente.':'No se pudo confirmar el envío de correo.';const node=document.getElementById('booking-update-mail');if(node)node.textContent=ui.updateMail;}});}
  toast('Cita actualizada. Termina a las ' + t12(end) + '.');
  render();
}

async function saveWalk() {
  if (!writeOk()) return;
  const w = ui.walk;
  w.name = document.getElementById('wi-name').value;
  w.phone = document.getElementById('wi-phone').value;
  w.email = document.getElementById('wi-email')?.value || '';
  if (w.phone && !phoneOk(w.phone)) { showErr('El WhatsApp lleva 10 dígitos.'); return; }
  const email=String(w.email||'').trim().toLowerCase();
  if (email && (email.length>320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) { showErr('Revisa el correo.'); return; }
  w.name=w.name.trim();
  const anonymous=!w.name&&!w.phone&&!email;
  const dur = durationFor(state, w.serviceId, 45);
  const spot = ownerWalkSpot(w,dur);
  if (!spot) { showErr('Ya no hay hueco hoy.'); return; }
  if(w.exceptional&&canBookException())return saveOwnerException(w,{name:w.name,phone:digits(w.phone),email,serviceId:w.serviceId,staffId:spot.staffId,date:spot.date,startMin:minutes(spot.start),source:'sincita',notes:'Sin cita'},'[data-save-walk]');
  const svc = serviceById(state, w.serviceId);
  const st = staffById(state, spot.staffId);
  let client = phoneOk(w.phone)?state.clients.find((c) => digits(c.whatsapp) === digits(w.phone)):null;
  if (!client&&!anonymous) {
    client = { id: uid('cli'), name: w.name||'Cliente sin cita', whatsapp: digits(w.phone), notes: 'Llegó sin cita.', freqWeeks: giro.returnWeeks, createdAt: new Date().toISOString() };
    state.clients.push(client);
  } else if(client&&w.name) client.name = w.name;
  const createdCode=uniqueCode(state.appointments.map((a) => a.code));
  state.appointments.push({
    id: uid('cit'),
    code: createdCode,
    ...(data.kind==='local'?{referenceCode:makeReferenceCode()}:{}),
    clientId: client?.id||null,
    clientName: w.name||client?.name||'Cliente sin cita',
    clientEmail: email,
    whatsapp: digits(w.phone),
    staffId: spot.staffId,
    staffName: st ? st.name : '',
    serviceId: svc.id,
    serviceName: svc.name,
    date: spot.date,
    start: spot.start,
    end: spot.end,
    durationMin: dur,
    price: svc.price,
    status: 'confirmada',
    source: 'sincita',
    notes: 'Sin cita',
    createdAt: new Date().toISOString(),
  });
  const finish=pendingButton(document.querySelector('[data-save-walk]'),'Generando cita…');
  const ok=await persist({recoverDraft:{},recoverWalk:{...w},recoverScreen:'sincita',createdCode});finish();if(!ok){updateBookingForm();return;}
  const made=state.appointments.find(a=>a.code===createdCode);if(made){showCreated(made);return;}
  ui.date = spot.date;
  ui.mode = 'day';
  ui.screen = 'agenda';
  toast('Anotado de ' + t12(spot.start) + ' a ' + t12(spot.end) + '. Ese hueco ya no se puede agendar.');
  render();
}

async function saveSettings() {
  if (!writeOk()) return;
  const name = document.getElementById('set-name').value.trim();
  const slug = slugify(document.getElementById('set-slug').value);
  if (!name) { showErr('El nombre no puede quedar vacío.'); return; }
  if (!slug) { showErr('La liga necesita letras o números.'); return; }
  if (await data.slugTaken(slug, state.business.id)) {
    showErr(data.kind === 'supabase' ? 'Esa liga ya la usa otro negocio.' : 'Esa liga ya la usa otro negocio en este aparato.');
    return;
  }
  if (!writeOk()) return;
  const wa = document.getElementById('set-wa').value;
  if (wa && !phoneOk(wa)) { showErr('El WhatsApp del negocio lleva 10 dígitos.'); return; }
  const hours = readHours(state.business.hours);
  const hErr = hoursError(hours);
  if (hErr) { showErr(hErr); return; }
  state.business.name = name;
  state.business.slug = slug;
  const addr = document.getElementById('place-address');
  state.business.address = addr ? addr.value.trim() : ((ui.place && ui.place.address) || '');
  state.business.lat = ui.place && ui.place.lat != null && ui.place.lat !== '' ? Number(ui.place.lat) : null;
  state.business.lng = ui.place && ui.place.lng != null && ui.place.lng !== '' ? Number(ui.place.lng) : null;
  state.business.whatsapp = digits(wa);
  state.business.cancelHours = Number(document.getElementById('set-cancel').value) || 2;
  state.business.hours = hours;
  const color = document.getElementById('set-color');
  if (color) state.business.brandColor = color.value;
  if (!await persist()) return;
  applyTheme(giro, state.business.brandColor);
  const url = new URL('index.html?n=' + encodeURIComponent(slug), location.href);
  history.replaceState(null, '', url.pathname + url.search);
  toast('Ajustes guardados');
  render();
}

document.getElementById('app').addEventListener('click', (e) => {
  const t = e.target.closest('button, a');
  if (!t || !document.getElementById('app').contains(t)) return;
  if (!ui) return;
  if (tourHost && tourHost.handleHelpClick(e)) return;
  if (saving) { e.preventDefault(); toast('Espera a que termine el guardado.'); return; }
  if (t.hasAttribute('data-team-switch-owner')) {
    const url = new URL(location.href);
    url.searchParams.delete('n');
    url.searchParams.set('team','select');
    location.assign(url.href);
    return;
  }
  if (t.hasAttribute('data-sign-out')) {
    data.signOut().then(() => location.reload()).catch((err) => toast(esc(err.message || 'No se pudo salir.')));
    return;
  }
  if(t.hasAttribute('data-owner-absence')&&data.absenceList){openAbsenceManager({data,bid:state.business.id,multiBranch:state.business.plan==='pro',staff:activeStaff(state),canWrite:!ro(),onClose:()=>{void refreshAgenda();}});return;}
  if (t.hasAttribute('data-notifications-open')) { ownerNotifications?.show(); return; }
  if (t.hasAttribute('data-agenda-refresh')) { void refreshAgenda(true); return; }
  if (t.dataset.nav) { statsLoader.clear(); ui.created=false;ui.changed=false;ui.screen = t.dataset.nav; render(); return; }
  if (t.hasAttribute('data-stats-retry')) { statsLoader.clear();render();return; }
  if (t.dataset.statsPeriod) {
    const p=t.dataset.statsPeriod;
    if (['today','week','month'].includes(p)|| (hasAdvancedStats(state.business.plan)&&['quarter','custom'].includes(p))) { ui.statsPeriod=p; render(); }
    return;
  }
  if (t.hasAttribute('data-stats-apply')) {
    if (!hasAdvancedStats(state.business.plan)) return;
    const from=document.getElementById('stats-from').value,to=document.getElementById('stats-to').value;
    try { statsRange(state.business.plan,'custom',todayISO(),from,to); ui.statsFrom=from;ui.statsTo=to;render(); } catch (err) { toast(esc(err.message)); }
    return;
  }
  if (t.hasAttribute('data-stats-export')||t.hasAttribute('data-stats-print')) {
    if (!hasAdvancedStats(state.business.plan)||ui.screen!=='resumen') return;
    if (!onlineStats()&&(state.appointments||[]).length>=1000) { toast('El historial cargado puede estar incompleto. No se exportará.'); return; }
    const report=onlineStats()?statsEntry()?.report:reportFor(state,ui,todayISO());
    if(!report){toast('Espera a que se cargue el reporte.');return;}
    if(t.hasAttribute('data-stats-print')) { const closed=[...document.querySelectorAll('.stats-detail:not([open])')]; closed.forEach(x=>x.open=true); window.print(); closed.forEach(x=>x.open=false); return; }
    const csv=statsCsv(report,state.business.plan);
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='Temporu-estadisticas.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return;
  }
  if (t.dataset.go) { ui.back = ui.screen; ui.screen = t.dataset.go; render(); return; }
  if (t.hasAttribute('data-back')) {
    if(ui.screen==='form'&&ui.draft?.id){ui.draft=ui.draft.id;ui.screen='detail';ui.back='agenda';}
    else if(ui.screen==='detail'||ui.screen==='sincita'||ui.screen==='form'){ui.screen='agenda';ui.back='agenda';ui.created=false;ui.changed=false;}
    else{ui.screen=['ajustes','ayuda'].includes(ui.screen)?'negocio':ui.back||'agenda';if(ui.screen==='form')ui.screen='agenda';}
    render();return;
  }
  if(t.hasAttribute('data-today')){ui.date=todayISO();render();return;}
  if (t.dataset.shift) { ui.date = addDays(ui.date, Number(t.dataset.shift)); render(); return; }
  if (t.dataset.view) { ui.mode = t.dataset.view; render(); return; }
  if (t.dataset.filter) { ui.staff = t.dataset.filter; render(); return; }
  if (t.dataset.appt) { ui.changed=false;ui.created=false;ui.draft = t.dataset.appt; ui.back = 'agenda'; ui.screen = 'detail'; render(); return; }
  if (t.hasAttribute('data-new')) { openNew(); return; }
  if (t.hasAttribute('data-walk')) {
    if (!writeOk()) return;
    const svc = activeServices(state)[0];
    const only = activeStaff(state);
    ui.walk = { staffId: (only.length <= 1 || state.business.plan === 'solo') && only[0] ? only[0].id : 'any', serviceId: svc ? svc.id : '', name: '', phone: '', email: '' };
    ui.back = 'agenda';
    ui.screen = 'sincita';
    render();
    return;
  }
  if(t.hasAttribute('data-exception-toggle')&&canBookException()&&!ui.draft.id){readForm();ui.draft.exceptional=!ui.draft.exceptional;ui.draft.start='';render();return;}
  if(t.hasAttribute('data-walk-exception')&&canBookException()){ui.walk.name=document.getElementById('wi-name').value;ui.walk.phone=document.getElementById('wi-phone').value;ui.walk.email=document.getElementById('wi-email')?.value||'';ui.walk.exceptional=!ui.walk.exceptional;render();return;}
  if (t.dataset.pickSvc) {
    readForm();
    ui.draft.serviceId = t.dataset.pickSvc;
    const s = serviceById(state, t.dataset.pickSvc);
    if (s) { ui.draft.durationMin = s.durationMin; ui.draft.price = s.price; ui.draft.serviceName = s.name; }
    if (ui.draft.start && !staffFree(state, ui.draft.staffId, ui.draft.date, ui.draft.start, durationFor(state, ui.draft.serviceId, ui.draft.durationMin), ui.draft.id)) ui.draft.start = '';
    render();
    return;
  }
  if (t.dataset.pickStaff) { readForm(); ui.draft.staffId = t.dataset.pickStaff; ui.draft.start = ''; render(); return; }
  if (t.dataset.pickDate) { readForm(); ui.draft.date = t.dataset.pickDate; ui.draft.start = ''; render(); return; }
  if (t.dataset.pickSlot) { readForm(); ui.draft.start = t.dataset.pickSlot; render(); return; }
  if(t.hasAttribute('data-book-client')){selectBookingClient(t.dataset.bookClient);return;}
  if(t.hasAttribute('data-close-created')){ui.created=false;ui.changed=false;ui.date=todayISO();ui.back='agenda';go('agenda');return;}
  if (t.hasAttribute('data-save-appt')) { saveAppt(); return; }
  if (t.dataset.rebook) {const previous=state.appointments.find(x=>x.id===t.dataset.rebook);if(previous)openNew(previous);return;}
  if (t.dataset.edit) { openEdit(t.dataset.edit); return; }
  if (t.dataset.askCancel) {
    const ap=state.appointments.find(x=>x.id===t.dataset.askCancel);if(!ap||appointmentTimeEnded(ap.date,ap.end,ap.status))return;
    if (!writeOk()) return;
    openSheet('<h3>¿Cancelar esta cita?</h3><p>El horario queda libre para alguien más. La cita sigue visible, marcada como cancelada.</p><div class="btn-row"><button type="button" class="btn danger" data-cancel-yes="' + t.dataset.askCancel + '" data-testid="confirm-cancel">Sí, cancelar</button><button type="button" class="btn outline" data-sheet-no>No, dejarla</button></div>');
    return;
  }
  if (t.dataset.wiStaff) { ui.walk.name = document.getElementById('wi-name').value; ui.walk.phone = document.getElementById('wi-phone').value; ui.walk.email = document.getElementById('wi-email')?.value || ''; ui.walk.staffId = t.dataset.wiStaff; render(); return; }
  if (t.dataset.wiSvc) { ui.walk.name = document.getElementById('wi-name').value; ui.walk.phone = document.getElementById('wi-phone').value; ui.walk.email = document.getElementById('wi-email')?.value || ''; ui.walk.serviceId = t.dataset.wiSvc; render(); return; }
  if (t.hasAttribute('data-save-walk')) { saveWalk(); return; }
  if (t.dataset.seg) { ui.seg = t.dataset.seg; render(); return; }
  if (t.dataset.client) { ui.clientId = t.dataset.client; ui.back = 'clientes'; ui.screen = 'ficha'; render(); return; }
  if (t.hasAttribute('data-save-notes')) {
    if (!writeOk()) return;
    const c = state.clients.find((x) => x.id === ui.clientId);
    if (c) c.notes = document.getElementById('c-notes').value;
    persist().then((ok) => { if (ok) toast('Notas guardadas'); });
    return;
  }
  if (t.dataset.rem) {
    const a = state.appointments.find((x) => x.id === t.dataset.rem);
    if (a && !ro()) { a.reminderSentAt = new Date().toISOString(); persist(); }
    return;
  }
  if (t.dataset.svc) { ui.svc = t.dataset.svc; ui.back = 'servicios'; ui.screen = 'servicio'; render(); return; }
  if (t.hasAttribute('data-save-svc')) { saveSvc(); return; }
  if (t.hasAttribute('data-del-svc')) { delSvc(); return; }
  if(t.dataset.editStaffHours&&data.staffWeeklyHoursSave){ui.staffHoursId=t.dataset.editStaffHours;ui.screen='staffhours';render();return;}
  if(t.hasAttribute('data-save-staff-hours')){void saveOwnerStaffHours();return;}
  if(t.hasAttribute('data-staff-vacation')&&data.absenceList){openAbsenceManager({data,bid:state.business.id,multiBranch:state.business.plan==='pro',staff:activeStaff(state).filter(p=>p.id===ui.staffHoursId),initialVacationStaff:ui.staffHoursId,canWrite:!ro(),onClose:()=>{void refreshAgenda();}});return;}
  if (t.hasAttribute('data-add-staff')) { addStaff(); return; }
  if (t.dataset.offStaff) { setStaff(t.dataset.offStaff, false); return; }
  if (t.dataset.onStaff) { setStaff(t.dataset.onStaff, true); return; }
  if (t.dataset.bwho) { keepBlk(); ui.blk.staffId = t.dataset.bwho; render(); return; }
  if (t.dataset.bkind) { keepBlk(); ui.blk.kind = t.dataset.bkind; render(); return; }
  if (t.dataset.bdate) { keepBlk(); ui.blk.date = t.dataset.bdate; render(); return; }
  if (t.hasAttribute('data-save-block')) { saveBlock(); return; }
  if (t.dataset.delBlock) {
    if (!writeOk()) return;
    state.blocks = state.blocks.filter((b) => b.id !== t.dataset.delBlock);
    persist({ deleteBlockId: t.dataset.delBlock }).then((ok) => { if (ok) { toast('Bloqueo quitado'); render(); } });
    return;
  }
  if (t.hasAttribute('data-save-settings')) { saveSettings(); return; }
  if (t.dataset.copy) { copyText(t.dataset.copy).then((ok) => toast(ok ? 'Liga copiada' : 'No se pudo copiar')); return; }
  if (t.hasAttribute('data-seed')) {
    if (!writeOk()) return;
    if (data.kind === 'supabase' && hasExamples()) {
      toast('Ya hay datos de ejemplo. No se reemplazan mientras la agenda está en línea.');
      return;
    }
    openSheet('<h3>¿Cargar datos de ejemplo?</h3><p>Se agregan clientes, citas y un bloqueo de comida con nombres claramente ficticios. No sustituye lo que ya capturaste de verdad.</p><div class="btn-row"><button type="button" class="btn primary" data-seed-yes>Sí, cargar ejemplo</button><button type="button" class="btn outline" data-sheet-no>Cancelar</button></div>');
    return;
  }
  if (t.hasAttribute('data-wipe')) {
    if (!writeOk() || data.kind === 'supabase') return;
    openSheet('<h3>¿Borrar todo?</h3><p>Se van las citas, los clientes y los bloqueos de este negocio. Los servicios, el equipo y los datos del negocio se quedan.</p><div class="btn-row"><button type="button" class="btn danger" data-wipe-yes data-testid="confirm-wipe">Sí, borrar</button><button type="button" class="btn outline" data-sheet-no>Cancelar</button></div>');
  }
});

let logoSelection=0;
document.getElementById('app').addEventListener('change', async (e) => {
  if (!ui || saving) return;
  if (ui.screen==='resumen'&&hasAdvancedStats(state.business.plan)&&['stats-staff','stats-service'].includes(e.target.id)) {
    if(e.target.id==='stats-staff')ui.statsStaff=e.target.value;else ui.statsService=e.target.value;render();return;
  }
  if(ui.screen==='staffhours')changeStaffHoursEditor(document,e.target);
  if (e.target.id === 'sa-on' || e.target.id === 'su-on') toggleDay(e.target);
  if (e.target.id === 'c-pick' && ui.draft) {
    readForm();
    const c = state.clients.find((x) => x.id === e.target.value);
    ui.draft.clientId = c ? c.id : '';
    if (c) { ui.draft.clientName = c.name; ui.draft.whatsapp = c.whatsapp || ''; ui.draft.clientEmail = (state.appointments||[]).filter(a=>a.clientId===c.id&&a.clientEmail).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0]?.clientEmail||''; }
    render();
  }
  if (!data.media && e.target.id === 'set-logo' && e.target.files && e.target.files[0]) {
    if (!writeOk()) return;
    const target=state,selection=++logoSelection;
    try {
      const logo = await fileToLogo(e.target.files[0]);
      if (state!==target||ui.screen!=='ajustes'||selection!==logoSelection||!writeOk()) return;
      state.business.logoDataUrl = logo;
      if (!await persist()) return;
      toast(data.kind === 'supabase' ? 'Logo guardado' : 'Logo guardado en este aparato');
      render();
    } catch(err) {
      if(state===target&&ui.screen==='ajustes'&&selection===logoSelection)showErr('No se pudo preparar el logo. Prueba otra imagen compatible.');
    }
  }
  if (e.target.id === 'set-color') {
    state.business.brandColor = e.target.value;
    applyTheme(giro, e.target.value);
    syncColorPicker(e.target, giro.accentChoices);
  }
});

document.getElementById('app').addEventListener('focusout', e=>{if(['c-name','c-phone','c-email','wi-name','wi-phone','wi-email'].includes(e.target.id)){e.target.dataset.touched='1';updateBookingForm();}});
document.getElementById('app').addEventListener('input', (e) => {
  if(e.target.id==='c-search'){updateClientSearch();return;}
  if(['c-name','c-phone','c-email','wi-name','wi-phone','wi-email'].includes(e.target.id))updateBookingForm();
  if (ui && e.target.id === 'cq') {
    ui.query = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const q = document.getElementById('cq');
    if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (err) { /* vacío */ } }
  }
});

function keepBlk() {
  const f = document.getElementById('b-from');
  const to = document.getElementById('b-to');
  if (f) ui.blk.from = f.value;
  if (to) ui.blk.to = to.value;
}

async function saveBlock() {
  if (!writeOk()) return;
  keepBlk();
  const k = ui.blk;
  if (k.kind !== 'dia' && minutes(k.to) <= minutes(k.from)) { showErr('La hora final tiene que ser después de la inicial.'); return; }
  const b = { id: uid('blk'), staffId: k.staffId, kind: k.kind };
  if (k.kind !== 'comida') b.date = k.date;
  if (k.kind !== 'dia') { b.from = k.from; b.to = k.to; }
  state.blocks.push(b);
  if (!await persist()) return;
  toast('Listo. Ese horario ya no se puede agendar.');
  render();
}

async function saveSvc() {
  if (!writeOk()) return;
  const name = document.getElementById('sv-name').value.trim();
  const price = Math.round(Number(document.getElementById('sv-price').value));
  const durationMin = Number(document.getElementById('sv-dur').value) || 45;
  if (!name) { showErr('Ponle nombre al servicio.'); return; }
  if (!(price >= 0)) { showErr('Revisa el precio.'); return; }
  const patch = { name, price, durationMin, category: document.getElementById('sv-cat').value, note: document.getElementById('sv-note').value.trim(), active: true };
  if (ui.svc === 'new') state.services.push(Object.assign({ id: uid('srv'), icon: 'sparkle' }, patch));
  else {
    const s = state.services.find((x) => x.id === ui.svc);
    if (s) Object.assign(s, patch);
  }
  if (!await persist()) return;
  ui.screen = 'servicios';
  toast('Servicio guardado');
  render();
}

async function delSvc() {
  if (!writeOk()) return;
  if (activeServices(state).length <= 1) { toast('Deja al menos un servicio activo.'); return; }
  const s = state.services.find((x) => x.id === ui.svc);
  if (s) s.active = false;
  if (!await persist()) return;
  ui.screen = 'servicios';
  toast('El servicio ya no se muestra al agendar');
  render();
}

async function saveOwnerStaffHours(){
 if(!writeOk())return;const p=staffById(state,ui.staffHoursId);if(!p)return;
 let hours;try{hours=readStaffHours(document);}catch(err){showErr(err.message);return;}
 saving=true;agendaEpoch++;
 try{
  const r=await saveWeeklyHours(data,state.business.id,p.id,p.teamVersion,hours);if(!r)return;
  state=await data.load(state.business.id);ui.screen='equipo';render();toast('Horario guardado');
  if(r.cases?.length){const cases=await data.absenceList(state.business.id);void dispatchPendingAbsenceMail(cases.filter(c=>r.cases.includes(c.id)).flatMap(c=>c.items||[]),state.business.id,x=>data.sendAppointmentUpdate(x));openAbsenceManager({data,bid:state.business.id,multiBranch:state.business.plan==='pro',staff:activeStaff(state),canWrite:!ro(),initialCase:r.cases.length===1?r.cases[0]:null,onClose:()=>{void refreshAgenda();}});}
 }catch(err){showErr(err.message||'No se confirmó el horario. Actualiza antes de repetir.');}finally{saving=false;}
}

async function addStaff() {
  if (!writeOk()) return;
  const name = document.getElementById('st-name').value.trim();
  if (!name) { showErr('Escribe el nombre.'); return; }
  const plan = getPlan(state.business.plan);
  if (activeStaff(state).length >= plan.maxStaff) {
    showErr('Tu plan ' + plan.name + ' cubre ' + plan.maxStaff + ' ' + (plan.maxStaff === 1 ? 'persona' : 'personas') + '. Pídele a quien te instaló la agenda que lo cambie si necesitas más. No se borra nada.');
    return;
  }
  const colors = [giro.palette.acc, '#E07A5F', '#1B4332', '#D4AF6A', '#2F6F62'];
  state.staff.push({ id: uid('stf'), name, role: giro.defaultStaffRole, color: colors[state.staff.length % colors.length], active: true });
  state.staff.at(-1).role=document.getElementById('st-role')?.value.trim()||giro.defaultStaffRole;
  if (!await persist()) return;
  toast(name + ' ya está en el equipo');
  render();
}

async function setStaff(id, active) {
  if (!writeOk()) return;
  const p = state.staff.find((x) => x.id === id);
  if (!p) return;
  if (!active && activeStaff(state).length <= 1) { toast('Tiene que quedar al menos una persona activa.'); return; }
  if (active) {
    const plan = getPlan(state.business.plan);
    if (activeStaff(state).length >= plan.maxStaff) {
      toast('Ese plan ya está lleno. No se puede activar a alguien más.');
      return;
    }
  }
  p.active = active;
  if (!await persist()) return;
  render();
}

bindSheet(async (btn) => {
  if (btn.dataset.cancelYes) {
    closeSheet();
    if (!writeOk()) return;
    const a = state.appointments.find((x) => x.id === btn.dataset.cancelYes);
    if (!a) return;
    a.status = 'cancelada';
    a.updatedAt = new Date().toISOString();
    if (!await persist()) return;
    if(data.sendAppointmentUpdate)void data.sendAppointmentUpdate({business:state.business.id,appointment:a.id});
    toast('Cita cancelada. El horario quedó libre.');
    ui.screen = 'detail';
    ui.draft = a.id;
    render();
    return;
  }
  if (btn.hasAttribute('data-seed-yes')) {
    closeSheet();
    if (!writeOk()) return;
    if (data.kind === 'supabase' && hasExamples()) {
      toast('Ya hay datos de ejemplo. No se reemplazan mientras la agenda está en línea.');
      return;
    }
    const res = loadExample(state, giro);
    if (!res.ok) { toast(res.reason); return; }
    if (!await persist()) return;
    toast('Cargamos datos de ejemplo');
    ui.screen = 'agenda';
    render();
    return;
  }
  if (btn.hasAttribute('data-wipe-yes')) {
    closeSheet();
    if (!writeOk() || data.kind === 'supabase') return;
    wipeOperations(state);
    if (!await persist()) return;
    toast('Listo, borramos citas, clientes y bloqueos');
    ui.screen = 'agenda';
    render();
  }
});

function missing() {
  const remote = data.kind === 'supabase';
  applyTheme(getGiro('barberia'), null);
  document.getElementById('app').innerHTML = '<div class="scroll"><div class="pad" style="padding-top:calc(48px + var(--sat))"><div class="eyebrow">Agenda</div>'
    + '<h1 class="h1" style="margin-top:8px">Esta liga todavía no abre un negocio</h1>'
    + '<p class="sub">' + (remote
      ? 'Esta cuenta no tiene un negocio en esta liga. La agenda se abre con el correo del cliente que quedó en el alta. Si entraste con la cuenta master, cierra sesión y entra con ese correo.'
      : 'Pídele a quien te instaló la agenda que te comparta tu acceso. Cada negocio entra por su propia liga.')
    + '</p></div></div>';
}

async function main() {
  if (data.kind === 'blocked') { showBlocked(data.message); return; }
  try {
    if (data.kind === 'supabase') {
      const proLink=readProInviteLink(location.href);
      if(proLink.hash){
        history.replaceState(null,'',location.pathname+location.search);
        await mountProTokenSetup(document.getElementById('app'),data,proLink);
        return;
      }
      const session = await data.session();
      const user = session.user || await promptAuth(data,{eyebrow:'Tu negocio',subtitle:'Entra con la cuenta autorizada para tu negocio.'});
      if (!user) return;
      // Master is a server-verified operator, never a business membership. Preserve deep links.
      if (!proLink.id && !qs('n') && !qs('pro') && !qs('team')) {
        try {
          const master = await data.isMaster();
          if (master.ok) { location.replace('/alta/'); return; }
        } catch (_) { /* Non-master tenant routing still requires its original server permissions. */ }
      }
      accountEmail = user.email || '';
      accountUserId = user.id || user.email || 'cuenta';
      const raw = await data.team.businesses();
      const requestedPro=qs('pro');
      let proInvites=[];
      if(data.proMyInvites&&(proLink.id||raw.length===0||requestedPro)){
        try{proInvites=await data.proMyInvites();}catch(error){if(proLink.id)throw error;}
      }
      if(proLink.id||proInvites.length&&!requestedPro&&raw.length===0&&qs('proSkipInvites')!=='1'){
        mountProInvites(document.getElementById('app'),data,proInvites,proLink.id);
        return;
      }
      if (data.proScope && (requestedPro || raw.length===0)) {
        // Legacy Solo/Team login remains the normal entry for conventional memberships.
        let scope=[];
        try {scope=await data.proMyLocations();} catch(error) {if(requestedPro)throw error;}
        const delegated=scope.filter(row=>row.role_name!=='owner');
        if(requestedPro||delegated.length){
          mountProEntry(document.getElementById('app'),data,requestedPro?scope:delegated,requestedPro,user.id);
          return;
        }
      }
      const invites = await data.team.invites();
      if (!Array.isArray(invites)) throw new Error('No se pudieron verificar las invitaciones.');
      if(data.proScope&&!requestedPro&&!qs('n')&&qs('team')!=='select'&&raw.length>1&&!invites.length){
        try{
          const scope=await data.proMyLocations(),owned=scope.filter(r=>r.role_name==='owner');
          const brands=[...new Set(owned.map(r=>r.brand_id))];
          if(brands.length===1&&raw.every(r=>r.role==='owner'&&!r.suspended&&owned.some(x=>x.local_id===r.id))){
            mountProEntry(document.getElementById('app'),data,scope,brands[0],user.id);return;
          }
        }catch{/* Preserve the conventional membership picker if Pro scope cannot be loaded. */}
      }
      canSelectBusiness = raw.length > 1 || invites.length > 0;
      const slug = qs('n');
      const route = qs('team') === 'select' && !slug
        ? {kind:'select',list:memberships(raw),unavailable:false}
        : chooseMembership(raw,slug,invites.length>0);
      if (route.kind === 'select') { mountMembershipPicker(data,route,invites); return; }
      if (route.kind === 'admin') { mountAdmin(data,route.member,user.id); return; }
      // Full owner data only after the server returned owner for this exact business.
      state = await data.load(route.member.id);
    } else {
      const slug = qs('n');
      state = slug ? await data.load(slug) : await data.loadActive();
    }
  } catch (err) {
    showBlocked(err.message || 'No se pudo abrir la agenda.');
    return;
  }
  if (!state) { missing(); return; }
  if(data.kind==='supabase'&&state.business.plan==='pro'&&data.proScope&&qs('proBranch')!=='1'){
    try{
      const scope=await data.proMyLocations();
      const entry=scope.find(row=>row.local_id===state.business.id&&row.role_name==='owner');
      if(entry){mountProEntry(document.getElementById('app'),data,scope,entry.brand_id,accountUserId);return;}
    }catch(error){showBlocked(error.message||'No se pudo abrir Temporu Pro.');return;}
  }
  if(state.business.plan==='pro')applyProBrandLabel();
  await data.setActive(state.business.id);
  giro = getGiro(state.business.giroId);
  applyTheme(giro, state.business.brandColor);
  document.title = state.business.name + ' · Temporu';
  ui = freshUi();
  if(data.kind==='supabase'&&qs('proBranch')==='1'&&['equipo','ajustes','servicios','bloqueos'].includes(qs('proScreen')))ui.screen=qs('proScreen');
  ownerNotifications=createAgendaNotifications({data,bid:state.business.id,root:document.getElementById('app'),canRead:()=>Boolean(state)});
  render();
  void ownerNotifications.refresh();
  bindAgendaRefresh();
  if(qs('absenceCase')&&data.absenceList){openAbsenceManager({data,bid:state.business.id,multiBranch:state.business.plan==='pro',staff:activeStaff(state),canWrite:!ro(),initialCase:qs('absenceCase'),onClose:()=>{void refreshAgenda();}});}
  else ensureTourHost().maybeAutoStart();
}

function agendaRefreshContext() {
  if (!state || ui?.screen!=='agenda' || saving || document.visibilityState!=='visible'
      || document.getElementById('sheetbg')?.hidden===false || tourHost?.isActive()) return null;
  return state.business.id+':'+agendaEpoch;
}
const agendaRefresh=createAgendaRefresh({
  context:agendaRefreshContext,
  load:async()=>{
    void ownerNotifications?.refresh();
    const fresh=await data.load(state.business.id);
    if(!fresh) throw new Error('No se pudo abrir la agenda');
    return fresh;
  },
  apply:fresh=>{
    const recovering=reloadRequired;
    reloadRequired=false;
    if(!recovering&&sameAgenda(state,fresh))return;
    state=fresh;
    giro=getGiro(state.business.giroId);
    if(ui.staff!=='all'&&!activeStaff(state).some(person=>person.id===ui.staff))ui.staff='all';
    applyTheme(giro,state.business.brandColor);
    renderAtScroll(document.getElementById('app'),render);
  },
  onBusy:busy=>setRefreshBusy(document.getElementById('app'),busy),
  onManual:ok=>toast(ok?'Agenda actualizada':'No se pudo actualizar. Intenta de nuevo.'),
});
function refreshAgenda(manual=false){refreshElapsedCards(document.getElementById('app'));return agendaRefresh.run(manual);}
function bindAgendaRefresh() {
  if(bindAgendaRefresh.done)return;
  bindAgendaRefresh.done=true;
  bindAgendaPolling(agendaRefresh,{onWake:()=>refreshElapsedCards(document.getElementById('app'))});
}

main().catch(()=>showBlocked('No se pudo abrir Temporu. Recarga la página para volver a intentar.'));



