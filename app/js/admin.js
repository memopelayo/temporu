import {masterTabFromSearch,masterBottomNav,masterBreadcrumb,applyAdminTheme,setAdminTheme,renderAdminAppearance} from './admin-chrome.js?v=20261230themes1';
import {masterDashboardModel,masterKpis,masterPlanMix,masterSystemSummary,masterQueueFrame,masterBusinessMatches,masterFilterBar} from './master-dashboard.js?v=20261230f2';
/**
 * Alta de negocio. La usa la cuenta master.
 * Sin Supabase, los negocios viven en este aparato.
 * Con Supabase, el master entra, registra al cliente en esta misma pantalla
 * y el negocio queda a nombre de esa cuenta, no de la master.
 */
import { mailNoteHtml, renderCuenta, renderNoMaster } from './alta-cuenta.js?v=20261230c1';
import { mountAltaOtp, normalizeOtp, otpOk } from './alta-otp.js?v=38d3f001bd';
import { hoursEditor, hoursError, personRow, readHours, toggleDay, durOptions, catOptions, colorPickerHtml, syncColorPicker, normColor } from './bits.js?v=36e1dcddff';
import { destroyMap, mountPlaceEditor, placeEditorHtml } from './place.js?v=e7912d51dc';
import { promptAuth, showBlocked } from './auth.js?v=c3f9de5d18';
import { createData } from './data/index.js?v=20261230f3';
import { applyTheme, bindSheet, closeSheet, copyText, fileToLogo, openSheet, toast } from './dom.js?v=dee1b89adc';
import { mascotHtml } from './brand.js?v=2357325906';
import { GIROS, getGiro } from './giros/index.js?v=3251423e05';
import { ic } from './icons.js?v=9435651878';
import { msgShareClient, msgShareOwner, waHref } from './messages.js?v=5d6d731a5f';
import { getPlan, planNameHtml, planPriceLine, PLANS, staffRoom } from './plans.js?v=20261230e1';
import { clientBookUrl, ownerAgendaUrl } from './paths.js?v=e00f3d57f0';
import { esc, hoursFromGiro, initials, slugify, uid } from './util.js?v=4eeeb7f0e3';
import { prepareLogo, prepareLocalPhoto } from './team/brand-media.js?v=7adf3f81ea';
import { onboardingDefaults, buildTeam, planFits, renderTeamFields, specialtyPicker, readSpecialty } from './team/onboarding.js?v=ab12d88fff';
import { readPermissionPicker } from './admin-permissions.js?v=a4732b06b2';

import { mountCommercialMaster } from './team/pro-commercial.js?v=51c7b7d06d';

const data = createData();
const STEPS = 6;
let list = [];
let workQueue = null;
let workQueueError = false;
let masterTab=masterTabFromSearch(location.search), operatorOverview=null, historyRows=null, historyError=false, historyMore=false;
let providerStatus=null, providerBusy=false, providerError=false;
let panelLedger=null, panelBusy=false, panelError=false;
let masterDetailId=null;
let masterFilters={query:'',plan:'all',status:'all',focus:null};
let mode = 'home';
let alta = null;
let accountEmail = '';
const WAIT_MS = 3 * 60 * 1000;
const POLL_MS = 4000;
let cuentaPhase = 'datos';
let cuentaEmail = '';
let clientAccount = null;
let cuentaBusy = false;
let waitToken = 0;
let waitTimer = null;
let waitClock = null;
let resetConfirm = '';
let resetBusy = false;
let resetSummaryText = '';

function ownerUrl(slug) {
  return ownerAgendaUrl(slug);
}
function bookUrl(slug) {
  return clientBookUrl(slug);
}

function blank() {
  const giro = GIROS[0];
  return {
    step: 0,
    giroId: giro.id,
    name: '',
    slug: '',
    slugTouched: false,
    hours: hoursFromGiro(giro),
    services: giro.defaultServices.map((s) => Object.assign({}, s)),
    staff: [{ name: '' }],
    onboarding: onboardingDefaults(),
    address: '',
    whatsapp: '',
    lat: null,
    lng: null,
    plan: 'solo',
    brandColor: giro.palette.acc,
    logoDataUrl: null,
    mediaDrafts: {}, mediaBusy: false, mediaErrors: [],
    saved: null,
  };
}

function giro() { return getGiro(alta.giroId); }

function teamSelection() {
  return alta.plan==='solo'?buildTeam({...alta.onboarding,management:'self',ownerAttends:true},[],clientAccount?.email||''):buildTeam(alta.onboarding, alta.staff, clientAccount?.email || '');
}

function capture() {
  if (!alta || alta.step === 6) return;
  if (alta.step === 2) {
    const name = document.getElementById('biz-name');
    const slug = document.getElementById('biz-slug');
    if (name) alta.name = name.value;
    if (slug) alta.slug = slug.value;
    const addr = document.getElementById('place-address');
    if (addr) alta.address = addr.value.trim();
    const wa = document.getElementById('biz-wa');
    if (wa) alta.whatsapp = wa.value;
    alta.hours = readHours(alta.hours);
  }
  if (alta.step === 3) {
    const rows = Array.from(document.querySelectorAll('[data-svc]'));
    if (rows.length) {
      alta.services = rows.map((row) => ({
        name: row.querySelector('[data-f="name"]').value,
        category: row.querySelector('[data-f="cat"]').value,
        price: row.querySelector('[data-f="price"]').value,
        durationMin: Number(row.querySelector('[data-f="dur"]').value),
        note: row.querySelector('[data-f="note"]').value,
        icon: row.getAttribute('data-icon') || 'sparkle',
      }));
    }
  }
  if (alta.step === 4) {
    const rows = Array.from(document.querySelectorAll('[data-person]'));
    if(alta.plan!=='solo') alta.staff = rows.map((row) => ({ name: row.querySelector('[data-f=name]').value,role:readSpecialty(row) }));
    if(document.querySelector('#owner-specialty [data-specialty-select]')) alta.onboarding.ownerRole=readSpecialty(document.getElementById('owner-specialty'));
    for (const [id,key] of [['team-owner-name','ownerName'],['team-admin-name','adminName'],['team-admin-email','adminEmail']]) {
      const input=document.getElementById(id); if(input) alta.onboarding[key]=input.value;
    }
    const attends=document.getElementById('team-owner-attends');
    if(attends) alta.onboarding.ownerAttends=attends.checked;
    if (document.querySelector('[data-perm-list="alta"]')) alta.onboarding.adminPermissions = readPermissionPicker(document.getElementById('app'));
  }
}

function showErr(msg) {
  const el = document.getElementById('err');
  if (el) { el.hidden = false; el.textContent = msg; }
  else toast(esc(msg));
}

function hideErr() {
  const el = document.getElementById('err');
  if (!el) return;
  el.hidden = true;
  el.textContent = '';
}

function flowTop() {
  const dots = [];
  for (let i = 0; i < STEPS; i++) dots.push('<i class="' + (i <= alta.step ? 'on' : '') + '"></i>');
  return '<div class="flow-top"><button type="button" class="back" data-back aria-label="Atrás">' + ic('arrow-left', 18)
    + '</button><div class="brand">Alta de negocio</div><div class="steps" aria-hidden="true">' + dots.join('') + '</div></div>';
}

function renderGiro() {
  const cards = GIROS.map((g) => {
    const on = g.id === alta.giroId;
    return '<button type="button" class="choice' + (on ? ' on' : '') + '" data-giro="' + g.id + '" data-testid="giro-' + g.id + '">'
      + mascotHtml(52, 'pose-' + g.id, g.mascotSelector, 'pose')
      + '<span class="t"><b>' + esc(g.label) + '</b><small>' + esc(g.description) + '</small></span>'
      + '<span class="radio">' + (on ? ic('check', 13, '#fff') : '') + '</span></button>';
  }).join('');
  return flowTop() + '<div class="scroll pad-action"><div class="pad"><div class="hello">' + mascotHtml(52, 'mascot-welcome', giro().mascotSelector)
    + '<div class="copy"><div class="eyebrow">Paso 1 de ' + STEPS + '</div>'
    + '<h1 class="h1" style="margin-top:8px">¿Qué tipo de negocio es?</h1></div></div>'
    + '<p class="sub">Esto define cómo se habla, los servicios de inicio y los colores. Luego se puede ajustar.</p>'
    + (clientAccount
      ? '<p class="note">' + ic('info', 16) + '<span>La cuenta del cliente es ' + esc(clientAccount.email) + '. El negocio queda a su nombre.</span></p>'
      : '')
    + '<div class="giro-list">' + cards + '</div></div></div>'
    + '<div class="actionbar"><button type="button" class="btn primary" data-next data-testid="wizard-next" data-check-visible="1">Continuar ' + ic('arrow-right', 18) + '</button></div>';
}

function renderNegocio() {
  const g = giro();
  return flowTop() + '<div class="scroll pad-action"><div class="pad"><div class="hello">' + mascotHtml(48, 'mascot-negocio', 'poses/general-maletin.webp')
    + '<div class="copy"><div class="eyebrow">Paso 3 de ' + STEPS + '</div>'
    + '<h1 class="h1" style="margin-top:8px">Nombre, liga y horario</h1></div></div>'
    + '<p class="sub">La liga es la dirección que van a compartir. ' + esc(g.kicker) + '.</p>'
    + '<div class="form">'
    + '<div class="f"><label for="biz-name">Nombre del negocio</label><div class="inp">' + ic('storefront', 18)
    + '<input id="biz-name" data-testid="biz-name" maxlength="48" value="' + esc(alta.name) + '" placeholder="Ej. Navaja Norte"></div></div>'
    + '<div class="f"><label for="biz-slug">Liga corta</label><div class="inp">' + ic('link', 18)
    + '<input id="biz-slug" data-testid="biz-slug" maxlength="40" autocapitalize="off" value="' + esc(alta.slug) + '" placeholder="navaja-norte"></div></div>'
    + '</div>'
    + placeEditorHtml(alta)
    + '<div class="form"><div class="f"><label for="biz-wa"><i>WhatsApp</i> del negocio</label><div class="inp"><span class="pre">+52</span>'
    + '<input id="biz-wa" data-testid="biz-wa" inputmode="numeric" maxlength="10" value="' + esc(alta.whatsapp || '') + '" placeholder="222 000 0000"></div></div>'
    + '<p class="helper">10 dígitos. No se manda código por <i>WhatsApp</i>. Sirve para que el cliente avise al negocio.</p>'
    + (String(alta.whatsapp || '').replace(/\D/g, '').length === 10
      ? '<a class="btn outline sm" data-testid="try-wa" href="https://wa.me/52' + String(alta.whatsapp).replace(/\D/g, '') + '" target="_blank" rel="noopener">Probar número</a>'
      : '')
    + '</div>'
    + hoursEditor(alta.hours)
    + '<p class="err" id="err" hidden></p>'
    + '</div></div>'
    + '<div class="actionbar"><button type="button" class="btn primary" data-next data-testid="wizard-next" data-check-visible="1">Continuar ' + ic('arrow-right', 18) + '</button></div>';
}

function renderServicios() {
  const g = giro();
  const rows = alta.services.map((s, i) => {
    return '<div class="svc-edit" data-svc data-icon="' + esc(s.icon || 'sparkle') + '">'
      + '<div class="top"><b>Servicio ' + (i + 1) + '</b><button type="button" class="xbtn" data-rm-svc aria-label="Quitar servicio">' + ic('x', 16) + '</button></div>'
      + '<div class="form" style="margin-top:0">'
      + '<div class="f"><label>Nombre</label><div class="inp"><input data-f="name" value="' + esc(s.name) + '" maxlength="40"></div></div>'
      + '<div class="f2"><div class="f"><label>Precio</label><div class="inp"><span class="pre">$</span><input data-f="price" inputmode="numeric" value="' + esc(s.price) + '"></div></div>'
      + '<div class="f"><label>Duración</label><div class="inp"><select data-f="dur">' + durOptions(s.durationMin) + '</select></div></div></div>'
      + '<div class="f2"><div class="f"><label>Categoría</label><div class="inp"><select data-f="cat">' + catOptions(g.categories, s.category) + '</select></div></div>'
      + '<div class="f"><label>Nota</label><div class="inp"><input data-f="note" value="' + esc(s.note || '') + '" maxlength="32" placeholder="Opcional"></div></div></div>'
      + '</div></div>';
  }).join('');
  return flowTop() + '<div class="scroll pad-action"><div class="pad"><div class="eyebrow">Paso 4 de ' + STEPS + '</div>'
    + '<h1 class="h1" style="margin-top:8px">Servicios de inicio</h1>'
    + '<p class="sub">Ya vienen los de una ' + esc(g.label.toLowerCase()) + '. Cámbiales precio, duración o quita los que no usen.</p>'
    + rows
    + '<button type="button" class="btn outline" data-add-svc style="margin-top:8px">' + ic('plus', 18) + 'Agregar servicio</button>'
    + '<p class="err" id="err" hidden></p></div></div>'
    + '<div class="actionbar"><button type="button" class="btn primary" data-next data-testid="wizard-next" data-check-visible="1">Continuar ' + ic('arrow-right', 18) + '</button></div>';
}

function agendaCount() {
  if (alta.plan === 'solo') return 1;
  const named = (alta.staff || []).filter((s) => String(s.name || '').trim()).length;
  return named + (alta.onboarding.ownerAttends ? 1 : 0);
}

function renderEquipo() {
  const g = giro();
  const solo=alta.plan==='solo';
  const max = getPlan(alta.plan).maxStaff;
  const used = agendaCount();
  const left = Number.isFinite(max) ? Math.max(0, max - used) : Infinity;
  const rows = solo?'':alta.staff.map(s=>'<div class="hcard" data-person><div class="row"><div class="ibox">'+ic('user',18)+'</div><div class="t"><input data-f="name" aria-label="Nombre" maxlength="40" value="'+esc(s.name)+'" placeholder="Nombre" style="width:100%;border:0;background:transparent"></div><button type="button" class="xbtn" data-rm-person aria-label="Quitar">'+ic('x',16)+'</button></div>'+specialtyPicker(s.role,g.defaultStaffRole,g.id)+'</div>').join('');
  const cupo = Number.isFinite(max)
    ? '<p class="note" data-testid="staff-quota">Este plan admite hasta ' + max + ' ' + (max === 1 ? 'persona' : 'personas') + ' en la agenda. '
      + (left === 0 ? 'Ya no quedan lugares.' : ('Quedan ' + left + (left === 1 ? ' lugar.' : ' lugares.')))
      + (alta.onboarding.ownerAttends ? ' Si el dueño también atiende, cuenta como 1.' : ' El dueño que no atiende y el administrador no cuentan.')
      + '</p>'
    : '';
  return flowTop() + '<div class="scroll pad-action"><div class="pad"><div class="eyebrow">Paso 5 de ' + STEPS + '</div>'
    + '<h1 class="h1" style="margin-top:8px">' + 'Configura tu equipo</h1>'
    + cupo
    + renderTeamFields(alta.onboarding, g.defaultStaffRole, data.kind === 'supabase',solo,g.id)
    + '<div class="list" style="margin-top:14px">' + rows + '</div>'
    + (solo?'':'<button type="button" class="btn outline" data-add-person style="margin-top:10px"' + (left <= 0 ? ' disabled' : '') + '>' + ic('plus', 18) + 'Agregar persona</button>')
    + '<p class="err" id="err" hidden></p></div></div>'
    + '<div class="actionbar"><button type="button" class="btn primary" data-next data-testid="wizard-next" data-check-visible="1">Continuar ' + ic('arrow-right', 18) + '</button></div>';
}

function renderPlan() {
  const cards=PLANS.filter(p=>data.kind!=='supabase'||p.id!=='pro').map(p=>'<button type="button" class="choice'+(alta.plan===p.id?' on':'')+'" data-plan="'+p.id+'" data-testid="plan-'+p.id+'"><span class="t"><b>'+(p.id==='barberia'?'Team':planNameHtml(p))+'</b><small>'+esc(p.points[0])+'</small></span><span class="radio">'+(alta.plan===p.id?ic('check',13,'#fff'):'')+'</span></button>').join('');
  return flowTop()+'<div class="scroll pad-action"><div class="pad"><div class="eyebrow">Paso 2 de '+STEPS+'</div><h1 class="h1" style="margin-top:8px">Elige el plan</h1><div class="plan-list">'+cards+'</div></div></div><div class="actionbar"><button type="button" class="btn primary" data-next data-testid="wizard-next">Continuar '+ic('arrow-right',18)+'</button></div>';
}

function renderMarca() {
  const g=giro();
  const swatches = g.accentChoices.map((c) => {
    const on = normColor(alta.brandColor) === normColor(c);
    return '<button type="button" class="swatch' + (on ? ' on' : '') + '" data-color="' + c + '" style="background:' + c + '" aria-label="Color ' + c + '"></button>';
  }).join('');
  const logo = alta.logoDataUrl
    ? '<img id="logo-preview" alt="" src="' + alta.logoDataUrl + '" style="width:64px;height:64px;border-radius:50%;object-fit:cover">'
    : '<div class="mark" id="logo-preview" style="width:64px;height:64px;font-size:20px">' + esc(initials(alta.name || 'N')) + '</div>';
  return flowTop() + '<div class="scroll pad-action"><div class="pad"><div class="eyebrow">Paso 6 de ' + STEPS + '</div>'
    + '<h1 class="h1" style="margin-top:8px">Marca</h1>'
    + '<div class="sec"><h3>Color de acento</h3></div>'
    + '<div class="swatches">' + swatches
    + colorPickerHtml('color-free', alta.brandColor, g.accentChoices) + '</div>'
    + (data.media
      ? '<div class="sec"><h3>Imágenes opcionales</h3></div>'+['logo','local'].map(kind=>{
        const label=kind==='logo'?'Logo':'Foto del local',draft=alta.mediaDrafts[kind];
        return '<div class="hcard"><b>'+label+'</b>'+(draft?'<img class="media-preview'+(kind==='local'?' local':'')+'" src="'+esc(draft.preview)+'" alt="'+label+'">':'')+'<label class="btn outline sm filebtn">Elegir imagen<input type="file" data-alta-media="'+kind+'" accept="image/*" '+(alta.mediaBusy?'disabled':'')+'></label>'+(draft?'<button type="button" class="btn ghost sm" data-clear-media="'+kind+'">Quitar</button>':'')+'</div>';
      }).join('')+'<p class="helper">Se optimizan automáticamente.</p>'
      : '<div class="sec"><h3>Logo <span class="m2">opcional</span></h3></div><div class="logo-row">' + logo
        + '<label class="btn outline sm filebtn" style="width:auto;padding:0 16px">Subir logo<input id="logo-file" type="file" accept="image/*"></label></div>')
    + '<p class="err" id="err" hidden></p></div></div>'
    + '<div class="actionbar"><button type="button" class="btn primary" data-next data-testid="wizard-next" data-check-visible="1" '+(alta.mediaBusy?'disabled':'')+'>Crear negocio ' + ic('check', 18) + '</button></div>';
}

function linkCard(kicker, url, copyId, shareHref, shareId) {
  return '<div class="linkbox"><div class="k">' + kicker + '</div><div class="u" data-testid="' + (copyId === 'copy-owner' ? 'owner-link' : 'booking-link') + '">'
    + '<a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(url)+'</a></div><div class="btns">'
    + '<button type="button" class="btn outline sm" data-copy="' + esc(url) + '" data-testid="' + copyId + '">' + ic('link', 16) + 'Copiar</button>'
    + '<a class="btn outline sm" data-testid="' + shareId + '" href="' + esc(shareHref) + '" target="_blank" rel="noopener">' + ic('whatsapp-logo', 16) + 'WhatsApp</a>'
    + '</div></div>';
}

function inviteNoteHtml(mail) {
  if (mail && mail.sent) {
    return '<p class="note" data-testid="invite-note">Se envió la invitación al administrador. También puedes copiar la liga desde Administradores y permisos.</p>';
  }
  if (mail && mail.reason === 'not_configured') {
    return '<p class="note" data-testid="invite-note">La invitación quedó registrada. El envío de correo está desactivado en este servidor; el dueño puede copiar la liga en Ajustes.</p>';
  }
  return '<p class="note" data-testid="invite-note">La invitación del administrador quedó registrada. Si el correo no salió, el dueño puede reenviarla o copiar la liga en Ajustes → Administradores y permisos.</p>';
}

function renderListo() {
  const b = alta.saved.business;
  const owner = ownerUrl(b.slug);
  const book = bookUrl(b.slug);
  const shareO = waHref('', msgShareOwner(b, owner, book));
  const shareB = waHref('', msgShareClient(b, book));
  const client = clientAccount && clientAccount.email;
  return '<div class="scroll"><div class="pad" style="padding-top:calc(24px + var(--sat))"><div class="eyebrow">Listo</div>'
    + '<h1 class="h1" style="margin-top:8px">' + esc(b.name) + ' ya tiene agenda</h1>'
    + '<p class="sub">' + (client
      ? 'Quedó a nombre de ' + esc(client) + '. La liga de administrador es la suya. La de clientes es la que se comparte para agendar.'
      : 'Mándale al dueño su liga. La de clientes es la que se comparte para agendar. Esta pantalla de alta no aparece en la app del dueño.')
    + '</p>'
    + (client ? mailNoteHtml(alta.mail, client) : '')
    + (alta.mediaErrors?.length ? '<p class="note">El negocio se creó, pero no se pudo guardar: '+esc(alta.mediaErrors.join(', '))+'. El dueño puede subir estas imágenes en Configuración; no repitas el alta.</p>' : '')
    + (client && alta.onboarding.management==='help' ? inviteNoteHtml(alta.inviteMail) : '')
    + linkCard('Liga del administrador', owner, 'copy-owner', shareO, 'share-owner')
    + linkCard('Liga para clientes', book, 'copy-booking', shareB, 'share-booking')
    + '<div class="btn-row">'
    + (client
      ? '<p class="helper" data-testid="owner-session-note">La liga de clientes es pública. Para administrar, el dueño entra con su cuenta; la sesión master no abre su agenda.</p>'
      : '<a class="btn primary" data-testid="open-agenda" href="' + esc(owner) + '">' + ic('calendar-dots', 18) + 'Abrir la agenda</a>')
    + '<button type="button" class="btn outline" data-home>' + ic('storefront', 18) + 'Ver negocios</button>'
    + '<button type="button" class="btn ghost" data-new>Dar de alta otro</button>'
    + '</div></div></div>';
}

function renderMasterWork(queueOnly=false) {
  if (data.kind !== 'supabase') return '';
  const model=masterDashboardModel({queue:workQueue,overview:operatorOverview,businesses:list});
  if(panelLedger?.commercial)model.renewals=masterRenewals().filter(b=>b.days_left>=0).length;
  const pending=(workQueue?.pending||[]).map((p,index)=>({p,index})).sort((a,b)=>Number(b.p.overdue)-Number(a.p.overdue));
  const accounts=pending.map(({p,index})=>{
    const state=p.state==='email'?'Correo sin confirmar':p.state==='password'?'Contraseña pendiente':'Configuración pendiente';
    const action=p.state==='password'?'Reenviar liga para crear contraseña':'Reenviar código';
    return '<article class="md-queue-row'+(p.overdue?' overdue':'')+'"><div class="md-queue-info"><span class="md-icon">'+ic(p.overdue?'warning-circle':'clock',18)+'</span><div><strong>'+esc(p.email)+'</strong><p class="md-state-text">'+esc(state)+(p.overdue?' · Más de 48 h':'')+'</p></div></div><div class="md-queue-actions">'+(!p.has_business?'<button type="button" class="btn primary sm" data-master-resume="'+index+'">Retomar alta</button>':'')+((p.has_business||p.state==='password')?'<button type="button" class="btn outline sm" data-master-resend="'+index+'">'+action+'</button>':'')+'</div></article>';
  }).join('');
  const activity=(workQueue?.attention||[]).map(p=>'<article class="md-queue-row"><div class="md-queue-info"><span class="md-icon">'+ic('storefront',18)+'</span><div><strong>'+esc(p.name)+'</strong><p>'+(p.reason==='first_booking'?'7 días o más sin primera cita':'14 días o más sin nuevas citas')+'</p></div><button type="button" class="md-text-button" data-master-focus="'+esc(p.id)+'">Ver '+ic('caret-right',14)+'</button></div></article>').join('');
  const queueHtml=masterQueueFrame(model,accounts,activity,workQueue?'':workQueueError?'No se pudo consultar el seguimiento. Pulsa actualizar.':'Consultando seguimiento…');
  if(queueOnly)return masterRenewalCard()+queueHtml;
  return masterKpis(model)+masterGoalCard()+masterRenewalCard()+'<div class="md-layout">'+queueHtml+'<aside class="md-secondary">'+masterPlanMix(model)+masterSystemSummary(model)+'</aside></div>';
}

async function resumeMasterAccount(index, resend=false) {
  if(cuentaBusy)return;
  const row=workQueue?.pending?.[index];
  if(!row || (resend ? !(row.has_business||row.state==='password') : row.has_business))return;
  cuentaBusy=true;
  try {
    const result=await data.provisionClient(resend?'resend':'status',{email:row.email});
    if(!result?.ok)throw Error(result?.message||'No se pudo consultar el alta.');
    if(resend){
      toast(result.confirmed&&!result.passwordPending?'El acceso ya está configurado. Si necesita cambiar la contraseña, puede recuperarla.':'Solicitud de correo realizada.');
      await refresh();
      return;
    }
    cuentaEmail=result.email||row.email;
    if(result.confirmed&&result.userId){
      advanceConfirmed(result,'Correo confirmado. Continuamos con la configuración.');
      return;
    }
    mode='cliente';clientAccount=null;alta=null;
    beginWait();
  }catch(err){toast(esc(err.message||'No se pudo retomar el alta.'));}
  finally{cuentaBusy=false;}
}

function operatorState(id){return operatorOverview?.businesses?.find(b=>b.id===id);}
function renderTestControl(b){
  if(data.kind!=='supabase')return '<button type="button" class="btn ghost sm" data-remove="'+esc(b.id)+'">'+ic('trash',16)+'Quitar de este aparato</button>';
  const x=operatorState(b.id);
  if(!x)return '';
  if(x.test)return '<p class="helper">Negocio de prueba</p><button type="button" class="btn ghost sm" data-test-action="unmark" data-test-id="'+esc(b.id)+'">Conservar como negocio</button>'
    +(x.eligible&&x.paused?'<button type="button" class="btn danger sm" data-test-action="delete" data-test-id="'+esc(b.id)+'">Eliminar prueba</button>':'<p class="helper">Para eliminar: negocio pausado, sin historial, imágenes ni relación Pro.</p>');
  if(!x.eligible)return '';
  return '<button type="button" class="btn ghost sm" data-test-action="mark" data-test-id="'+esc(b.id)+'">Clasificar como prueba</button>';
}
async function changeTest(id,action){
  if(cuentaBusy)return;
  const b=list.find(x=>x.id===id),state=operatorState(id);
  if(!b||!state)return;
  const phrases={mark:'MARCAR PRUEBA',unmark:'CONSERVAR',delete:'ELIMINAR PRUEBA'};
  const phrase=phrases[action]; if(!phrase)return;
  const msg=action==='delete'?'Se eliminará únicamente la configuración de esta prueba vacía. No se eliminará la cuenta de acceso.':action==='mark'?'Solo clasifica negocios ficticios. Los negocios reales deben conservarse.':'El negocio dejará de estar marcado como prueba.';
  const typed=window.prompt(b.name+' — '+msg+' Escribe '+phrase+' para confirmar.');
  if(typed!==phrase)return;
  cuentaBusy=true;
  try{await data.masterTestAction(id,action,typed);toast(action==='delete'?'Prueba eliminada. Acceso conservado.':'Clasificación actualizada.');await refresh();}
  catch(e){toast(esc(e.message||'No se pudo completar la acción.'));}
  finally{cuentaBusy=false;}
}
const auditLabels={business_created:'Alta de negocio',plan_changed:'Plan o estado actualizado',access_changed:'Acceso o permisos',commercial_action:'Gestión comercial Pro',test_marked:'Marcado como prueba',test_unmarked:'Clasificación retirada',test_deleted:'Prueba eliminada'};
function masterNav(){return masterBottomNav(masterTab);}
const masterMoney=n=>Number(n).toLocaleString('es-MX',{style:'currency',currency:'MXN'});
const todayMX=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City'}).format(new Date());
const masterDate=v=>v?new Date(v.length===10?v+'T12:00:00Z':v).toLocaleDateString('es-MX',{timeZone:'America/Mexico_City'}):'Sin fecha';
function masterCommercial(){return panelLedger?.commercial||null;}
function masterRenewals(){return (masterCommercial()?.businesses||[]).filter(b=>!b.is_branch&&!b.is_test&&Number.isInteger(b.days_left)&&b.days_left<=30).sort((a,b)=>a.days_left-b.days_left);}
function masterRenewalLabel(n){return n<0?'Vencida · '+Math.abs(n)+' d':n===0?'Vence hoy':n===1?'Mañana':'En '+n+' días';}
function masterGoalCard(){
 const c=masterCommercial();
 if(!c)return '<section class="md-card md-form-card"><h2>Meta comercial mensual</h2>'+ledgerStatus()+'</section>';
 const progress=Math.round(100*c.actual/c.goal);
 return '<section class="md-card md-form-card md-goal" data-testid="master-goal"><div class="md-section-head"><h2>Meta comercial mensual</h2><button class="md-text-button" data-master-tab="ajustes">Editar meta '+ic('caret-right',14)+'</button></div><div class="md-goal-numbers"><strong>'+esc(c.actual)+' / '+esc(c.goal)+'</strong><span>'+esc(progress)+'%</span></div><div class="md-goal-progress" role="progressbar" aria-label="Avance de meta mensual" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.min(100,progress)+'"><span style="width:'+Math.min(100,progress)+'%"></span></div><p class="helper">'+esc(c.month)+' · Altas del mes, sin sucursales ni negocios marcados como prueba.</p></section>';
}
function masterGoalSettings(){
 const c=masterCommercial();
 return '<section class="md-card md-form-card"><h2>Meta comercial mensual</h2>'+(c?'<form data-panel-form="goal"><label>Nuevos negocios por mes<input name="goal" type="number" min="1" max="10000" step="1" value="'+esc(c.goal)+'" required></label><button type="submit" class="btn primary">Guardar meta</button></form>':ledgerStatus())+'</section>';
}
function masterRenewalCard(){
 const renew=masterRenewals();
 return '<section class="md-card md-form-card" data-testid="master-renewals"><div class="md-section-head"><h2>Renovaciones</h2><span class="md-count">'+(masterCommercial()?renew.length:'—')+'</span></div>'+(masterCommercial()?(renew.length?renew.map(b=>'<button class="md-history-row md-renew-row" data-master-focus="'+esc(b.id)+'"><span><strong>'+esc(b.name)+'</strong><span class="meta">'+esc(masterDate(b.renew_on))+'</span></span><span class="md-renew-badge '+(b.days_left<=7?'urgent':b.days_left<=15?'soon':'')+'">'+esc(masterRenewalLabel(b.days_left))+'</span></button>').join(''):'<p class="md-empty">Sin renovaciones próximas ni vencidas.</p>'):ledgerStatus())+'</section>';
}
function masterBusinessDates(b){
 const c=masterCommercial()?.businesses?.find(x=>x.id===b.id);
 if(!c)return '';
 return '<div class="md-business-dates"><div><span>Alta</span><strong>'+esc(masterDate(c.created_on))+'</strong></div><div><span>'+(c.is_branch?'Renovación de marca':'Próxima renovación')+'</span><strong>'+esc(masterDate(c.renew_on))+'</strong></div></div>'+(!c.is_branch&&!c.official_expiry?'<details class="md-renew-edit"><summary>Editar fecha de renovación</summary><form data-panel-form="renewal"><input name="business" type="hidden" value="'+esc(b.id)+'"><label>Fecha de renovación<input type="date" name="renew_on" value="'+esc(c.renew_on)+'" min="'+esc(c.created_on)+'" required></label><p class="helper">Solo cambia el seguimiento administrativo.</p><button class="btn outline sm" type="submit">Guardar fecha</button></form></details>':'');
}
function masterAudience(m){return m.audience==='business'?(m.recipient_name||'Negocio individual'):({all:'Todos los negocios',solo:'Solo',barberia:'Team',pro:'Pro'})[m.audience]||'—';}
const masterSearchText=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function masterBusinessOptions(query=''){
 const q=masterSearchText(query),matches=list.filter(b=>!q||masterSearchText(b.name).includes(q));
 return '<option value="">'+(matches.length?'Seleccionar negocio':'Sin negocios encontrados')+'</option>'+matches.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.name)+'</option>').join('');
}
function filterMessageRecipients(form){
 const select=form.elements.business,selected=select.value;
 select.innerHTML=masterBusinessOptions(form.elements.business_search.value);
 if([...select.options].some(o=>o.value===selected))select.value=selected;
 form.querySelector('[data-message-match-count]').textContent=(select.options.length-1)+' negocios encontrados';
}
function ledgerStatus(){
 return panelLedger?'':'<p class="md-empty" role="status">'+(panelError?'No se pudo consultar.':'Cargando…')+'</p><button type="button" class="btn outline" data-panel-reload>Actualizar</button>';
}
function messageComposer(b=null){
 const recipient=b?'<input type="hidden" name="audience" value="business"><input type="hidden" name="business" value="'+esc(b.id)+'"><p class="helper">Destinatario: '+esc(b.name)+'</p>':'<label>Destinatarios<select name="audience" required><option value="all">Todos los negocios</option><option value="solo">Solo</option><option value="barberia">Team</option><option value="pro">Pro</option><option value="business">Un negocio específico</option></select></label><div data-message-business hidden><label>Buscar negocio<input type="search" name="business_search" placeholder="Nombre del negocio" autocomplete="off"></label><label>Negocio<select name="business">'+masterBusinessOptions()+'</select></label><p class="helper" data-message-match-count>'+list.length+' negocios encontrados</p></div>';
 return '<form data-panel-form="send">'+recipient+'<label>Importancia<select name="priority"><option value="normal">Normal</option><option value="high">Importante</option></select></label><label>Título<input name="title" required maxlength="100"></label><label>Mensaje<textarea name="body" required maxlength="1000" rows="4"></textarea></label><label>Programar envío (opcional)<input type="datetime-local" name="schedule_at"></label><p class="helper">Hora de Ciudad de México. Si no eliges fecha, se publica de inmediato en la campanita.</p><button type="submit" class="btn primary" '+(panelBusy||!panelLedger?'disabled':'')+'>'+ic('paper-plane-right',18)+'Enviar o programar</button></form>';
}
function masterMessageHistory(b=null){
 const history=(panelLedger?.messages||[]).filter(m=>!b||m.recipients?.includes(b.id));
 return '<section class="md-card md-form-card"><h2>Historial de comunicados</h2>'+ledgerStatus()+(panelLedger?(history.length?history.map(m=>{
  const scheduled=m.deliver_at&&new Date(m.deliver_at)>new Date(),cancelled=!!m.cancelled_at,stamp=m.deliver_at||m.created_at;
  const status=cancelled?'Cancelado':scheduled?'Programado':'Disponible';
  return '<article class="md-history-row"><strong>'+esc(m.title)+'</strong><span class="md-detail-chip">'+status+'</span><p class="helper">'+esc(m.body)+'</p><div class="meta">'+esc(new Date(stamp).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}))+' · '+esc(masterAudience(m))+' · '+esc(m.reader_count??'—')+' usuarios que lo leyeron</div>'+(!cancelled&&scheduled&&!m.renewal_cycle?'<button class="btn outline sm" data-cancel-message="'+esc(m.id)+'">Cancelar envío</button>':'')+'</article>';
 }).join(''):'<p class="md-empty">Aún no has enviado comunicados.</p>'):'')+'</section>';
}
function renderMasterMessages(){
 return '<section class="md-card md-form-card"><h2>Nuevo comunicado</h2><p class="helper">Aparecerá en la campanita. No se envía correo ni WhatsApp.</p>'+messageComposer()+'</section>'+masterMessageHistory();
}
const masterRole=r=>({owner:'Dueño',admin:'Administrador',general_manager:'Gerente general',local_admin:'Administrador de sucursal'})[r]||r;
function masterDetailCard(b){
 const c=masterCommercial()?.businesses?.find(x=>x.id===b.id),d=panelLedger?.detail?.id===b.id?panelLedger.detail:null;
 const fields='<input type="hidden" name="business" value="'+esc(b.id)+'">';
 const access=d?d.users.map(u=>{
  const action=u.delegated?'revoke_pro':u.suspended?'reactivate':'suspend';
  return '<article class="md-detail-user"><strong>'+esc(u.email)+'</strong><p class="helper">'+esc(masterRole(u.role))+(u.location?' · '+esc(u.location):'')+' · '+(u.suspended?'Desactivado':'Activo')+'</p><div class="md-detail-actions"><button type="button" class="btn outline sm" data-master-recovery="'+esc(u.user_id)+'">Enviar recuperación</button>'+(u.role!=='owner'?'<form data-panel-form="access">'+fields+'<input type="hidden" name="user" value="'+esc(u.user_id)+'"><input type="hidden" name="kind" value="'+action+'"><button type="submit" class="btn outline sm">'+(u.delegated?'Retirar acceso':u.suspended?'Reactivar acceso':'Desactivar acceso')+'</button></form>':'')+'</div></article>';
 }).join(''):'';
 const payments=(panelLedger?.payments||[]).filter(p=>p.business_id===b.id);
 return '<section class="md-card md-form-card md-detail-header"><div class="md-section-head"><div><h2>'+esc(b.name)+'</h2><p class="helper">'+planNameHtml(b.plan)+' · '+esc(getGiro(b.giroId).label)+'</p></div><span class="md-detail-chip">'+(b.planStatus==='consulta'?'Modo consulta / pausado':esc(b.planStatus||'Activo'))+'</span></div>'+masterBusinessDates(b)+'</section>'
 +'<details class="md-card md-form-card md-detail-section"><summary>'+ic('chat-circle-text',22)+'Enviar mensaje</summary>'+messageComposer(b)+'</details>'
 +(!c?.is_branch&&c?'<details class="md-card md-form-card md-detail-section"><summary>'+ic('calendar',22)+'Registrar renovación</summary><p class="helper">Registra un pago recibido y amplía un año desde '+esc(masterDate(c.renew_on))+'. Se cancelan avisos del ciclo anterior.</p><form data-panel-form="renew_paid">'+fields+'<input type="hidden" name="expected_date" value="'+esc(c.renew_on)+'"><label>Importe recibido (MXN)<input type="number" min="0.01" max="999999999.99" step="0.01" name="amount" required></label><label>Fecha de pago<input type="date" name="date" max="'+todayMX()+'" value="'+todayMX()+'" required></label><label>Referencia<input name="reference" maxlength="120"></label><button class="btn primary" type="submit">Confirmar renovación</button></form></details>':'')
 +'<details class="md-card md-form-card md-detail-section"><summary>'+ic('storefront',22)+'Plan, sucursales y estado</summary>'+renderBusinessCards([b],true)+'</details>'
 +'<details class="md-card md-form-card md-detail-section"><summary>'+ic('users',22)+'Usuarios y accesos</summary>'+(d?(access||'<p class="md-empty">No hay accesos registrados.</p>')+'<p class="helper">El dueño conserva su acceso. Para añadir o sustituir un administrador Pro, el dueño utiliza su gestión de accesos. Retirar un acceso revoca los permisos de este negocio, no la cuenta de otros negocios.</p><a class="btn outline sm" href="'+esc(ownerUrl(b.slug))+'">Abrir liga del negocio</a>': '<p class="helper">Consultando accesos o sin permiso para este negocio.</p><button class="btn outline sm" data-panel-reload>Actualizar</button>')+'</details>'
 +'<details class="md-card md-form-card md-detail-section"><summary>'+ic('coins',22)+'Historial de pagos</summary>'+(payments.length?payments.map(p=>'<article class="md-history-row"><strong>'+masterMoney(p.amount)+'</strong><p class="helper">'+esc(masterDate(p.paid_on))+' · '+esc(p.reference)+'</p></article>').join(''):'<p class="md-empty">Sin pagos registrados.</p>')+'</details>'
 +'<details class="md-card md-form-card md-detail-section"><summary>'+ic('note-pencil',22)+'Notas internas</summary>'+(d?'<form data-panel-form="note">'+fields+'<label>Nota privada<textarea name="note" maxlength="2000" rows="4">'+esc(d.note)+'</textarea></label><button type="submit" class="btn primary">Guardar nota</button></form>':'<p class="helper">Notas no disponibles.</p>')+'</details>'
 +'<details class="md-card md-form-card md-detail-section"><summary>'+ic('clock-counter-clockwise',22)+'Historial administrativo</summary>'+(d?.events?.length?d.events.map(e=>'<div class="md-history-row"><strong>'+esc(auditLabels[e.action]||({renewal_recorded:'Renovación registrada'})[e.action]||e.action)+'</strong><p class="helper">'+esc(e.detail||'')+' · '+esc(masterDate(e.created_at))+'</p></div>').join(''):'<p class="md-empty">Sin actividad registrada.</p>')+'</details>'
 + '<details class="md-card md-form-card md-detail-section"><summary>'+ic('lock-simple',22)+'Acciones delicadas</summary><p class="helper">Solo se puede eliminar una prueba vacía que cumpla las protecciones existentes. No se borran bases de datos reales.</p>'+renderTestControl(b)+'</details>'+masterMessageHistory(b);
}
function renderMasterIncome(){
 const payments=panelLedger?.payments||[];
 return '<section class="md-card md-form-card"><div class="md-kpi hero"><span>Pagos registrados este año</span><strong>'+ (panelLedger?masterMoney(panelLedger.year_total):'—')+'</strong><span>Registro manual · MXN</span></div>'+ledgerStatus()+'<h2>Registrar pago</h2><form data-panel-form="payment"><label>Negocio<select name="business" required>'+masterBusinessOptions()+'</select></label><label>Importe (MXN)<input type="number" name="amount" min="0.01" max="999999999.99" step="0.01" required></label><label>Fecha de pago<input type="date" name="date" max="'+todayMX()+'" value="'+todayMX()+'" required></label><label>Referencia o nota<input name="reference" maxlength="150"></label><p class="helper">Solo registra un pago recibido. No hace cobros ni modifica el plan o vencimiento.</p><button class="btn primary" type="submit" '+(panelBusy||!panelLedger?'disabled':'')+'>Registrar pago</button></form></section>'+masterRenewalCard()+'<section class="md-card md-form-card"><h2>Últimos pagos registrados</h2>'+(panelLedger?(payments.length?payments.map(p=>'<article class="md-history-row"><strong>'+esc(p.business_name)+' · '+masterMoney(p.amount)+'</strong><div class="meta">'+esc(masterDate(p.paid_on))+'</div><p class="helper">'+esc(p.reference)+'</p></article>').join(''):'<p class="md-empty">Sin pagos registrados.</p>'):ledgerStatus())+'</section>';
}
async function loadPanelLedger(){
 if(panelBusy)return;panelBusy=true;panelError=false;
 try{panelLedger=await data.masterPanelAction(masterTab==='detalle'?'detail':'list',masterTab==='detalle'?{business:masterDetailId}:{});}
 catch(e){panelError=true;panelLedger=null;}
 finally{panelBusy=false;if(mode==='home')render();}
}
async function submitPanelForm(form){
 if(panelBusy)return;
 const action=form.dataset.panelForm;
 const payload=Object.fromEntries(new FormData(form));
 if(['send','payment','renew_paid'].includes(action)){payload.id=form.dataset.requestId||crypto.randomUUID();form.dataset.requestId=payload.id;}
 delete payload.business_search;
 if(action==='send'&&(!payload.title.trim()||!payload.body.trim()||(payload.audience==='business'&&!payload.business))){toast('Completa el comunicado.');return;}
 const audience=form.elements.audience?.selectedOptions?.[0]?.textContent;
 const targetName=list.find(b=>b.id===payload.business)?.name||audience||'el negocio';
 if(['send','payment','renew_paid','access'].includes(action)&&!confirm(action==='send'?(payload.schedule_at?'¿Programar comunicado a ':'¿Enviar comunicado a ')+(payload.audience==='business'?targetName:audience)+'?':action==='access'?'¿Confirmar cambio de acceso?':action==='renew_paid'?'¿Registrar '+masterMoney(payload.amount)+' y ampliar la anualidad un año?':'¿Registrar '+masterMoney(payload.amount)+' como pago recibido?'))return;
 const detailIndex=masterTab==='detalle'?[...document.querySelectorAll('.md-detail-section')].indexOf(form.closest('.md-detail-section')):-1;
 panelBusy=true;const btn=form.querySelector('[type="submit"]');btn.disabled=true;
 try{panelLedger=await data.masterPanelAction(action,payload);toast(({send:payload.schedule_at?'Comunicado programado.':'Comunicado registrado.',payment:'Pago registrado.',renew_paid:'Renovación registrada.',access:'Acceso actualizado.',note:'Nota guardada.',goal:'Meta guardada.',renewal:'Fecha guardada.'})[action]);panelBusy=false;render();if(detailIndex>=0){const section=document.querySelectorAll('.md-detail-section')[detailIndex];if(section)section.open=true;}}
 catch(e){toast(esc(e.message||'No se pudo registrar.'));btn.disabled=false;}
 finally{panelBusy=false;if(document.contains(btn))btn.disabled=false;else{const current=document.querySelector('[data-panel-form] [type="submit"]');if(current)current.disabled=false;}}
}
document.getElementById('app').addEventListener('change',e=>{if(e.target.matches('input[name="admin-theme"]')&&e.target.checked&&document.body.classList.contains('admin-context')){if(setAdminTheme(e.target.value)){const status=document.querySelector('[data-theme-status]');if(status)status.textContent='Tema aplicado.';}}});
document.getElementById('app').addEventListener('input',e=>{const f=e.target.closest('[data-panel-form]');if(f&&!panelBusy){delete f.dataset.requestId;if(f.dataset.panelForm==='send'&&e.target.name==='business_search')filterMessageRecipients(f);}});
document.getElementById('app').addEventListener('submit',e=>{const f=e.target.closest('[data-panel-form]');if(f){e.preventDefault();submitPanelForm(f);}});
document.getElementById('app').addEventListener('change',e=>{const f=e.target.closest('[data-panel-form="send"]');if(f&&e.target.name==='audience'&&f.querySelector('[data-message-business]')){const one=e.target.value==='business';f.querySelector('[data-message-business]').hidden=!one;f.elements.business.required=one;if(one)filterMessageRecipients(f);}});
function renderSystem(){
  const s=operatorOverview?.system;
  if(!s)return '<h2>Sistema</h2><p class="note" role="status">No se pudo consultar el estado de la infraestructura.</p><button class="btn outline" data-refresh-master>Actualizar</button>';
  const metric=(label,value)=>'<div class="hcard"><div class="meta">'+esc(label)+'</div><strong>'+esc(String(value))+'</strong></div>';
  const date=new Date(s.checked_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'});
  const mib=(Number(s.db_bytes)/1048576).toFixed(1)+' MB';
  const provider=providerStatus;
  const external=provider?metric('Cloudflare · consulta externa',provider.cloudflare?.ok?'Respuesta confirmada':'No se confirmó respuesta')+metric('Brevo · acceso a API',provider.brevo?.ok?'Respuesta confirmada':'No disponible')+(provider.brevo?.plans||[]).map(p=>metric('Brevo · '+p.type+' ('+(p.creditsType||'créditos')+')',p.credits)).join('')+'<p class="helper">Créditos reportados por Brevo para toda la cuenta, no solo este entorno. Consulta: '+esc(new Date(provider.checkedAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}))+'</p>':'<p class="note" role="status">'+(providerBusy?'Consultando proveedores…':providerError?'No se pudo consultar a los proveedores.':'Aún no se consultan proveedores.')+'</p>';
  return '<h2>Sistema</h2><p class="helper">Última consulta: '+esc(date)+'</p><div class="md-system-metrics">'+metric('Supabase · respuesta de la base','Conexión confirmada')+metric('Tamaño de la base',mib)+metric('Incidencias pendientes (30 días)',s.incidents)+'</div>'
    +'<a class="btn outline" href="/app/ops/">Ver incidencias y reportes</a>'
    +'<h3>Correo de citas</h3><div class="md-system-metrics">'+metric('Cambios, cancelaciones y enlaces aceptados hoy',s.mail_sent_today)+metric('En cola',s.mail_pending)+metric('Envíos con problema',s.mail_problem)+'</div>'
    +(s.mail_oldest_pending?'<p class="helper">Más antiguo en cola: '+esc(new Date(s.mail_oldest_pending).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}))+'</p>':'')
    +'<p class="helper">Registro interno de correo; no representa toda la cuota de Brevo ni confirma recepción en la bandeja del cliente.</p>'
    +'<h3>Proveedores</h3><div class="md-system-metrics">'+external+'</div>'+'<p class="helper">Comprobación puntual; no equivale a seguimiento 24/7 ni a garantía de entrega de correo.</p>'
    +'<h3>Consolas externas</h3><p class="helper">Brevo: correo y créditos · Supabase: base de datos y autenticación · Cloudflare: alojamiento y tráfico. Se abren en otra pestaña y requieren acceso propio.</p><div class="btn-row"><a class="btn outline sm" href="https://app.brevo.com/" target="_blank" rel="noopener noreferrer">Abrir Brevo '+ic('arrow-square-out',14)+'</a><a class="btn outline sm" href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer">Abrir Supabase '+ic('arrow-square-out',14)+'</a><a class="btn outline sm" href="https://dash.cloudflare.com/" target="_blank" rel="noopener noreferrer">Abrir Cloudflare '+ic('arrow-square-out',14)+'</a><button class="btn outline" data-refresh-master>Actualizar</button></div>';
}
async function readProviders(){
  if(providerBusy)return;providerBusy=true;providerError=false;
  if(mode==='home'&&masterTab==='sistema')render();
  try{providerStatus=await data.masterProviderStatus();if(!providerStatus?.ok)throw Error('Consulta no disponible');}
  catch(_){providerStatus=null;providerError=true;}
  finally{providerBusy=false;if(mode==='home'&&masterTab==='sistema')render();}
}
function renderHistory(){
  if(historyRows===null)return '<h2>Historial de actividad</h2><p class="note">'+(historyError?'No se pudo consultar el historial.':'Cargando historial…')+'</p><button class="btn outline" data-history-reload>Actualizar</button>';
  return '<h2>Historial de actividad</h2><p class="helper">Registro desde la activación de esta herramienta.</p>'
    +(historyRows.length?historyRows.map(e=>'<div class="md-history-row"><strong>'+esc(auditLabels[e.action]||e.action)+'</strong><div>'+esc(e.business_name)+'</div><div class="meta">'+esc(e.actor)+(e.actor!=='Tú'&&e.actor_id?' · '+esc(e.actor_id.slice(0,8)):'')+' · '+esc(new Date(e.created_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}))+'</div>'+(e.detail?'<p class="helper">'+esc(e.detail)+'</p>':'')+'</div>').join(''):'<p class="helper">No hay acciones registradas todavía.</p>')
    +(historyMore?'<button type="button" class="btn outline" data-history-more>Ver anteriores</button>':'')+'<button type="button" class="btn outline" data-history-reload>Actualizar</button>';
}
async function readHistory(more=false){
  if(cuentaBusy)return;
  cuentaBusy=true;historyError=false;
  try{const rows=await data.masterHistory(more?historyRows.at(-1)?.id:null);historyRows=more?[...historyRows,...rows]:rows;historyMore=rows.length===50;}
  catch(e){historyError=true;toast(esc(e.message||'No se pudo consultar el historial.'));}
  finally{cuentaBusy=false;if(mode==='home'&&masterTab==='ajustes')render();}
}
function renderBusinessCards(rows,detail=false) {
  const cards = rows.map((b) => {
    const g = getGiro(b.giroId);
    const owner = ownerUrl(b.slug);
    const book = bookUrl(b.slug);
    const paused = b.planStatus === 'consulta';
    if(data.kind==='supabase'&&!detail)return '<article class="biz" data-testid="business-card" data-id="'+esc(b.id)+'"><header><div><h2>'+esc(b.name)+'</h2><div class="meta">'+esc(g.label)+' · '+planNameHtml(b.plan)+'</div><div class="md-business-status"><span class="'+(paused?'paused':'')+'">'+(paused?'Pausado':'Activo')+'</span>'+(operatorState(b.id)?.test?'<span class="test">Prueba</span>':'')+'</div></div><div class="mark" style="width:42px;height:42px">'+esc(initials(b.name))+'</div></header><button class="btn outline sm" data-master-detail="'+esc(b.id)+'">Ver negocio '+ic('caret-right',16)+'</button></article>';
    return '<article class="biz" data-testid="'+(detail?'business-plan-detail':'business-card')+'" data-id="' + esc(b.id) + '">'
      + '<header><div><h2>' + esc(b.name) + '</h2><div class="meta">' + esc(g.label) + ' · ' + planNameHtml(b.plan) + '</div>'+(data.kind==='supabase'?'<div class="md-business-status"><span class="'+(paused?'paused':'')+'">'+(paused?'Pausado':'Plan '+(b.planStatus==='activo'?'activo':esc(b.planStatus)))+'</span>'+(operatorState(b.id)?.test?'<span class="test">Prueba</span>':'')+'</div>':'')+'</div>'
      + '<div class="mark" style="width:42px;height:42px">' + esc(initials(b.name)) + '</div></header>'
      + (data.kind==='supabase'&&!detail?masterBusinessDates(b):'')
      + '<div class="f" style="margin-top:12px"><label for="plan-' + esc(b.id) + '">Plan</label><div class="inp"><select id="plan-' + esc(b.id) + '" data-set-plan="' + esc(b.id) + '" data-testid="plan-select" '+(b.plan==='pro'&&data.kind==='supabase'?'disabled':'')+'>'
      + PLANS.filter(p=>data.kind!=='supabase'||p.id!=='pro'||b.plan==='pro').map((p) => '<option value="' + p.id + '"' + (p.id === b.plan ? ' selected' : '') + '>' + esc(p.id === 'barberia' ? 'Team' : p.name) + '</option>').join('')
      + '</select></div></div>'
      + '<div class="actions">'
      + '<a class="btn primary sm" href="' + esc(owner) + '">' + ic('calendar-dots', 18) + (data.kind === 'supabase' ? 'Liga del administrador' : 'Abrir agenda') + '</a>'
      + '<a class="btn outline sm" href="' + esc(book) + '">' + ic('link', 18) + 'Página de clientes</a>'
      + (data.kind==='supabase'?'<button type="button" class="btn outline sm" data-pro-commercial="'+esc(b.id)+'">Gestión comercial Pro</button>':'')
      + (b.plan==='pro'&&data.kind==='supabase'?'':'<button type="button" class="btn outline sm" data-consulta="' + esc(b.id) + '" data-testid="modo-consulta">'
      + (paused ? ic('check', 16) + 'Reactivar negocio' : ic('eye', 16) + 'Pausar negocio') + '</button>')
      + (detail?'':renderTestControl(b))
      + '</div></article>';
  }).join('');
  return cards;
}
function filteredMasterBusinesses(){
  return list.filter(b=>masterBusinessMatches({...b,giroLabel:getGiro(b.giroId).label},masterFilters,operatorState(b.id)));
}
function masterBusinessListHtml(rows){
  return renderBusinessCards(rows)||'<div class="md-empty md-empty-filter">'+(list.length?'No hay negocios con estos filtros.':'Todavía no das de alta ningún negocio con esta cuenta.')+'</div>';
}
function updateMasterBusinessFilter(){
  const rows=filteredMasterBusinesses(),target=document.getElementById('master-business-results'),counter=document.getElementById('master-filter-count');
  if(target)target.innerHTML=masterBusinessListHtml(rows);
  if(counter)counter.textContent=rows.length+' de '+list.length+' registros';
}
function resetMasterFilters(){masterFilters={query:'',plan:'all',status:'all',focus:null};}
function renderHome() {
  if(data.kind==='supabase'){
    const btn='<button type="button" class="btn primary sm" data-new data-testid="new-business">'+ic('plus',17)+'Nueva alta</button>';
    let content='';
    if(masterTab==='inicio'||masterTab==='alertas')content=renderMasterWork(masterTab==='alertas');
    if(masterTab==='mensajes')content=renderMasterMessages();
    if(masterTab==='ingresos')content=renderMasterIncome();
    if(masterTab==='negocios'){
      const rows=filteredMasterBusinesses();
      content='<div class="md-section-head"><h2>Negocios</h2></div>'+masterFilterBar(masterFilters,rows.length,list.length)+'<div id="master-business-results" class="md-business-list">'+masterBusinessListHtml(rows)+'</div>';
    }
    if(masterTab==='detalle'){const b=list.find(x=>x.id===masterDetailId);content=b?masterDetailCard(b):'<p class="md-empty">Negocio no disponible.</p>';}
    if(masterTab==='sistema')content='<section class="md-card md-system-detail">'+renderSystem()+'</section>';
    if(masterTab==='ajustes')content=renderAdminAppearance()+masterGoalSettings()+'<section class="md-card md-form-card"><h2>Configuración</h2><button type="button" class="btn outline" data-master-tab="sistema">Estado del sistema</button></section><section class="md-card md-history-detail">'+renderHistory()+'<div class="btn-row"><button type="button" class="btn ghost" data-sign-out data-testid="sign-out">Cerrar sesión</button></div></section>'+renderResetPruebas();
    return '<div class="scroll"><main class="master-shell">'+masterBreadcrumb(masterTab,list.find(x=>x.id===masterDetailId)?.name)+'<header class="md-header"><div class="md-header-main"><h1>Panel maestro</h1><p class="md-account">'+(accountEmail?esc(accountEmail):'Cuenta master')+'</p></div><div class="md-header-actions"><button class="md-refresh md-bell" type="button" data-master-tab="alertas" aria-label="Alertas">'+ic('bell',21)+((workQueue?.pending?.length||0)+(workQueue?.attention?.length||0)+masterRenewals().length>0?'<span class="md-bell-dot"></span>':'')+'</button><button class="md-refresh" type="button" data-refresh-master aria-label="Actualizar dashboard" title="Actualizar">'+ic('arrows-clockwise',20)+'</button>'+((masterTab==='inicio'||masterTab==='negocios')?btn:'')+'</div></header>'+content+masterNav()+'</main></div>';
  }
  const cards=renderBusinessCards(list);
  return '<div class="scroll"><div class="pad" style="padding-top:calc(28px + var(--sat))"><div class="hello">'+mascotHtml(48,'mascot-negocios','poses/general-maletin.webp')+'<div class="copy"><div class="eyebrow">Para quien instala</div><h1 class="h1" style="margin-top:8px">Alta de negocio</h1></div></div><p class="sub">Aquí das de alta los negocios de este aparato. El dueño no ve esta pantalla: abre directo su agenda, con todo ya configurado.</p><button type="button" class="btn primary" data-new data-testid="new-business">'+ic('plus',18)+'Nueva alta</button>'+(cards||'<div class="empty">Todavía no hay negocios en este aparato.</div>')+'</div></div>';
}

function renderResetPruebas() {
  if (data.kind !== 'supabase') return '';
  const ready = resetConfirm === 'BORRAR' && !resetBusy;
  return '<section class="reset-pruebas" data-testid="reset-pruebas">'
    + '<div class="reset-pruebas-head">' + ic('trash', 18) + '<h2>Herramienta temporal de pruebas</h2></div>'
    + '<p class="note">' + ic('info', 16) + '<span>Solo para pruebas. Se quitará antes de salir a producción comercial.</span></p>'
    + '<p class="sub">Borra todos los negocios y las cuentas de prueba. Tu cuenta master no se toca.</p>'
    + '<div class="f"><label for="reset-confirm">Escribe BORRAR para confirmar</label>'
    + '<div class="inp"><input id="reset-confirm" data-testid="reset-confirm" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" value="' + esc(resetConfirm) + '"'
    + (resetBusy ? ' readonly' : '') + '></div></div>'
    + '<button type="button" class="btn danger" data-reset-pruebas data-testid="reset-pruebas-go"'
    + (ready ? '' : ' disabled') + '>'
    + (resetBusy ? 'Borrando negocios y cuentas…' : 'Borrar todos los negocios y cuentas de prueba')
    + '</button>'
    + (resetSummaryText ? '<p class="reset-pruebas-result" data-testid="reset-pruebas-result">' + esc(resetSummaryText) + '</p>' : '')
    + '</section>';
}

function render() {
  destroyMap();
  const app = document.getElementById('app');
  document.body.classList.toggle('master-dashboard',data.kind==='supabase'&&mode==='home');
  if (mode === 'cliente') {
    applyTheme(GIROS[0], null);
    const previousOtp = document.getElementById('otp-code');
    const keptOtp = previousOtp ? previousOtp.value : '';
    app.innerHTML = renderCuenta(cuentaPhase, cuentaEmail);
    document.title = 'Temporu · Alta';
    if (cuentaPhase === 'espera' || cuentaPhase === 'espera-tiempo') {
      const otp = document.getElementById('otp-code');
      if (otp && keptOtp) otp.value = normalizeOtp(keptOtp);
      mountAltaOtp(app, (token) => { if (!localPreview()) verifyCode(token); });
    }
    return;
  }
  if (mode === 'wizard' && alta) {
    applyTheme(giro(), alta.brandColor);
    const views = [renderGiro, renderPlan, renderNegocio, renderServicios, renderEquipo, renderMarca, renderListo];
    app.innerHTML = views[alta.step]();
    if (alta.step === 2) mountPlaceEditor(alta);
  } else {
    applyTheme(GIROS[0], null);
    app.innerHTML = renderHome();
  }
  document.title = mode==='home'&&data.kind==='supabase'?'Temporu Admin · Panel maestro':'Temporu · Alta';
}

async function refresh() {
  list = await data.list();
  if(data.kind==='supabase') {
    const [queue,overview,ledger]=await Promise.allSettled([data.masterWorkQueue(),data.masterOperatorOverview(),data.masterPanelAction(masterTab==='detalle'?'detail':'list',masterTab==='detalle'?{business:masterDetailId}:{})]);
    workQueue=queue.status==='fulfilled'?queue.value:null;workQueueError=!workQueue;
    operatorOverview=overview.status==='fulfilled'?overview.value:null;
    panelLedger=ledger.status==='fulfilled'?ledger.value:null;panelError=!panelLedger;
  }
  render();
}

async function goNext() {
  capture();
  const errEl = document.getElementById('err');
  if (errEl) errEl.hidden = true;
  if (alta.step === 2) {
    alta.name = alta.name.trim();
    if (!alta.name) { showErr('Escribe el nombre del negocio.'); return; }
    const slug = slugify(alta.slug || alta.name);
    if (!slug) { showErr('La liga solo puede llevar letras, números y guiones.'); return; }
    const waDigits = String(alta.whatsapp || '').replace(/\D/g, '');
    if (waDigits && waDigits.length !== 10) { showErr('El WhatsApp del negocio lleva 10 dígitos, o déjalo vacío.'); return; }
    alta.whatsapp = waDigits;
    if (await data.slugTaken(slug)) {
    showErr(data.kind === 'supabase' ? 'Esa liga ya la usa otro negocio.' : 'Esa liga ya la usa otro negocio en este aparato.');
    return;
  }
    const hErr = hoursError(alta.hours);
    if (hErr) { showErr(hErr); return; }
    alta.slug = slug;
  }
  if (alta.step === 3) {
    alta.services = alta.services.filter((s) => String(s.name || '').trim());
    if (!alta.services.length) { showErr('Deja al menos un servicio.'); return; }
    for (let i = 0; i < alta.services.length; i++) {
      const price = Math.round(Number(alta.services[i].price));
      if (!(price >= 0)) { showErr('Revisa los precios.'); return; }
      alta.services[i].price = price;
      alta.services[i].name = alta.services[i].name.trim();
      if (!alta.services[i].durationMin) alta.services[i].durationMin = 45;
    }
  }
  if (alta.step === 4 || alta.step === 5) {
    let team;
    try { team=teamSelection(); } catch(err) { showErr(err.message); return; }
    if (!planFits(alta.plan,team.people.length,alta.plan==='solo'?'self':alta.onboarding.management)) {
      showErr('El plan elegido no admite tantas personas. Ajusta el equipo o vuelve al plan.'); return;
    }
    if(alta.step===5) { await finish(team); return; }
  }
  alta.step += 1;
  render();
}

let creating=false;
async function finish(team) {
  if(creating||alta.mediaBusy)return;
  creating=true;
  const next=document.querySelector("[data-next]"); if(next) next.disabled=true;
  try { await createTeamBusiness(team); } finally { creating=false; if(next) next.disabled=false; }
}

async function createTeamBusiness(team) {
  const g = giro();
  const colors = [g.palette.acc, '#E07A5F', '#1B4332', '#D4AF6A', '#2F6F62'];
  const state = {
    v: 1,
    business: {
      id: uid('biz'),
      name: alta.name.trim(),
      slug: alta.slug,
      giroId: g.id,
      address: (alta.address || '').trim(),
      lat: alta.lat == null || alta.lat === '' ? null : Number(alta.lat),
      lng: alta.lng == null || alta.lng === '' ? null : Number(alta.lng),
      whatsapp: String(alta.whatsapp || '').replace(/\D/g, ''),
      hours: alta.hours,
      cancelHours: 2,
      plan: alta.plan,
      planStatus: 'activo',
      planExpiresAt: null,
      brandColor: alta.brandColor,
      logoDataUrl: data.media ? null : (alta.logoDataUrl || null),
      createdAt: new Date().toISOString(),
    },
    services: alta.services.map((s) => ({
      id: uid('srv'),
      name: s.name,
      category: s.category || g.categories[0],
      durationMin: Number(s.durationMin) || 45,
      price: Math.round(Number(s.price) || 0),
      icon: s.icon || 'sparkle',
      note: s.note || '',
      active: true,
    })),
    staff: team.people.map((s, i) => ({
      ...(s.ownerProfile && data.kind==='supabase' ? { ownerProfile: true } : {}),
      id: uid('stf'),
      name: s.name,
      role: s.role || '',
      color: colors[i % colors.length],
      active: true,
    })),
    clients: [],
    appointments: [],
    blocks: [],
    exampleLoaded: false,
  };
  if (data.kind === 'supabase') {
    if (!clientAccount || !clientAccount.userId) {
      showErr('Falta confirmar el correo del cliente.');
      return;
    }
    state.business.ownerId = clientAccount.userId;
    state.teamOnboarding = { adminDraft: team.adminDraft };
  }
  try {
    alta.saved = await data.save(state);
  } catch (err) {
    showErr(err.message || 'No se pudo crear el negocio.');
    return;
  }
  if(data.media){
    for(const kind of ['logo','local']){
      const draft=alta.mediaDrafts[kind]; if(!draft)continue;
      try{await data.media.put(alta.saved.business.id,kind,null,draft.blob);}
      catch(err){alta.mediaErrors.push(kind==='logo'?'logo':'foto del local');}
      finally{URL.revokeObjectURL(draft.preview);delete alta.mediaDrafts[kind];}
    }
  }
  if (alta.saved && alta.saved.logoWarning) toast(esc(alta.saved.logoWarning));
    alta.mail = null;
  alta.inviteMail = null;
  if (data.kind === 'supabase' && clientAccount) {
    try {
      alta.mail = await data.sendResumen(alta.saved.business.id);
    } catch (err) {
      alta.mail = { sent: false, reason: 'error' };
    }
    if (team.adminDraft && data.inviteAdminFromAlta) {
      try {
        alta.inviteMail = await data.inviteAdminFromAlta(alta.saved.business.id);
      } catch (err) {
        alta.inviteMail = { sent: false, reason: 'error' };
      }
    }
  }
  alta.step = 6;
  try { list = await data.list(); } catch (err) { list = list || []; }
  render();
  toast(data.kind === 'supabase' ? 'Negocio creado' : 'Negocio creado en este aparato');
}

function back() {
  capture();
  if (!alta || alta.step <= 0 || alta.step === 6) {
    for(const d of Object.values(alta?.mediaDrafts||{})) URL.revokeObjectURL(d.preview);
    mode = 'home';
    masterTab='inicio';
    alta = null;
    refresh();
    return;
  }
  alta.step -= 1;
  render();
}

async function setConsulta(id) {
  const current = list.find((b) => b.id === id);
  if (!current) return;
  const status = current.planStatus === 'consulta' ? 'activo' : 'consulta';
  if(data.kind==='supabase'&&masterTab==='detalle'&&!confirm((status==='consulta'?'¿Poner en modo consulta ':'¿Reactivar ')+current.name+'?'))return;
  try {
    await data.setBusinessPlan(id, current.plan, status);
  } catch (err) {
    toast(esc(err.message || 'No se pudo guardar.'));
    return;
  }
  toast(status === 'consulta' ? 'Quedó en modo consulta' : 'Plan reactivado');
  await refresh();
}

function restorePlanSelector(id, plan) {
  const sel = document.getElementById('plan-' + id);
  if (sel) sel.value = plan;
}

function activeStaffCountFromState(state) {
  const staff = state && (state.staff || (state.state && state.state.staff));
  if (!Array.isArray(staff)) return null;
  return staff.filter((s) => s && s.active !== false).length;
}

async function readActiveStaffCount(business) {
  try {
    const state = await data.load(business.id);
    const count = activeStaffCountFromState(state);
    if (count != null) return count;
  } catch (err) { /* La cuenta master no lee las tablas del dueño. */ }
  if (typeof data.loadPublic === 'function' && business.slug) {
    const pub = await data.loadPublic(business.slug);
    const count = activeStaffCountFromState(pub);
    if (count != null) return count;
  }
  throw new Error('No se pudo revisar el equipo de este negocio.');
}

function planLabel(planId) {
  return planId === 'barberia' ? 'Team' : getPlan(planId).name;
}

async function setPlan(id, plan) {
  const current = list.find((b) => b.id === id);
  if (!current) return;
  if (plan === current.plan) {
    restorePlanSelector(id, current.plan);
    return;
  }
  const status = current.planStatus === 'consulta' ? 'consulta' : 'activo';
  let activeCount = 0;
  try {
    activeCount = await readActiveStaffCount(current);
  } catch (err) {
    toast(esc(err.message || 'No se pudo guardar.'));
    restorePlanSelector(id, current.plan);
    return;
  }
  const target = getPlan(plan);
  const room = staffRoom(plan, activeCount);
  if (activeCount > 0 && (!planFits(plan, activeCount, 'self') || (Number.isFinite(room) && activeCount > target.maxStaff))) {
    toast(esc('Este negocio tiene ' + activeCount + ' personas activas; primero desactiva el equipo excedente antes de cambiar a ' + planLabel(plan) + '.'));
    restorePlanSelector(id, current.plan);
    return;
  }
  try {
    await data.setBusinessPlan(id, plan, status);
  } catch (err) {
    toast(esc(err.message || 'No se pudo guardar.'));
    restorePlanSelector(id, current.plan);
    return;
  }
  await refresh();
}

function askRemove(id) {
  const b = list.find((x) => x.id === id);
  openSheet('<h3>¿Quitar ' + esc(b ? b.name : 'este negocio') + '?</h3><p>'
    + (data.kind === 'supabase'
      ? 'Se borra de la cuenta: citas, clientes y la configuración. No se puede deshacer.'
      : 'Se borra de este aparato: citas, clientes y la configuración. No se puede deshacer.')
    + '</p>'
    + '<div class="btn-row"><button type="button" class="btn danger" data-remove-yes="' + esc(id) + '">Sí, quitarlo</button>'
    + '<button type="button" class="btn outline" data-sheet-no>Cancelar</button></div>');
}

document.getElementById('app').addEventListener('click', (e) => {
  const t = e.target.closest('button, a');
  if (!t || !document.getElementById('app').contains(t)) return;
  if(t.dataset.masterDetail){if(panelBusy||cuentaBusy)return;masterDetailId=t.dataset.masterDetail;masterTab='detalle';render();loadPanelLedger();return;}
  if(t.hasAttribute('data-master-detail-back')){if(panelBusy||cuentaBusy)return;masterTab='negocios';masterDetailId=null;render();return;}
  if(t.dataset.cancelMessage){if(panelBusy||!confirm('¿Cancelar el comunicado programado?'))return;panelBusy=true;t.disabled=true;data.masterPanelAction('cancel_message',{message:t.dataset.cancelMessage,...(masterTab==='detalle'?{business:masterDetailId}:{})}).then(v=>{panelLedger=v;toast('Comunicado cancelado.');}).catch(e=>toast(esc(e.message))).finally(()=>{panelBusy=false;render();});return;}
  if(t.dataset.masterRecovery){const u=panelLedger?.detail?.users?.find(x=>x.user_id===t.dataset.masterRecovery);if(!u||panelBusy||!confirm('¿Solicitar enlace de recuperación para '+u.email+'?'))return;panelBusy=true;t.disabled=true;Promise.all([import('./password-recovery.js?v=456a9f7d32'),import('./data/config.js?v=aca6cf2e39')]).then(async([mod,config])=>{const recovery=await mod.createRecovery(config.supabaseConfig,location.origin);await recovery.request(u.email);toast('Solicitud de recuperación realizada.');}).catch(e=>toast(esc(e.message))).finally(()=>{panelBusy=false;t.disabled=false;});return;}
  if(t.dataset.masterFilterPlan){resetMasterFilters();masterFilters.plan=t.dataset.masterFilterPlan;masterTab='negocios';render();return;}
  if(t.dataset.masterFocus){resetMasterFilters();const b=list.find(x=>x.id===t.dataset.masterFocus);if(!b)return;masterFilters.focus=b.id;masterFilters.query=b.name;masterTab='negocios';render();return;}
  if(t.hasAttribute('data-master-clear-filters')){resetMasterFilters();render();return;}
  if(t.hasAttribute('data-panel-reload')){loadPanelLedger();return;}
  if(t.dataset.masterTab||t.dataset.masterCrumb){if(cuentaBusy||panelBusy)return;const next=t.dataset.masterTab||t.dataset.masterCrumb;if(next==='negocios'&&masterTab!=='negocios'&&masterTab!=='detalle')resetMasterFilters();masterTab=next;masterDetailId=null;render();if(masterTab==='ajustes')readHistory();if(masterTab==='sistema')readProviders();if(['ingresos','mensajes'].includes(masterTab))loadPanelLedger();return;}
  if(t.dataset.testAction){changeTest(t.dataset.testId,t.dataset.testAction);return;}
  if(t.hasAttribute('data-history-reload')||t.hasAttribute('data-history-more')){readHistory(t.hasAttribute('data-history-more'));return;}
  if (t.hasAttribute('data-refresh-master')) { if(!cuentaBusy){cuentaBusy=true;t.disabled=true;t.setAttribute('aria-busy','true');refresh().catch(err=>toast(esc(err.message||'No se pudo actualizar.'))).finally(()=>{cuentaBusy=false;t.disabled=false;t.setAttribute('aria-busy','false');if(masterTab==='sistema')readProviders();});} return; }
  if (t.hasAttribute('data-master-resume')) { resumeMasterAccount(Number(t.dataset.masterResume)); return; }
  if (t.hasAttribute('data-master-resend')) { resumeMasterAccount(Number(t.dataset.masterResend),true); return; }
  if (t.dataset.reveal) {
    const input = document.getElementById(t.dataset.reveal);
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    t.setAttribute('aria-pressed', show ? 'true' : 'false');
    t.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    const label = t.querySelector('[data-reveal-label]');
    if (label) label.textContent = show ? 'Ocultar' : 'Mostrar';
    return;
  }
  if (t.hasAttribute('data-retry')) {
    if (!localPreview()) beginWait();
    return;
  }
  if (t.hasAttribute('data-resend')) {
    if (!localPreview()) resendLink();
    return;
  }
  if (t.hasAttribute('data-fix-email')) {
    stopWait();
    cuentaPhase = 'datos';
    clientAccount = null;
    render();
    return;
  }
  if (t.hasAttribute('data-sign-out')) {
    data.signOut().then(() => location.reload()).catch((err) => toast(esc(err.message || 'No se pudo salir.')));
    return;
  }
  if (t.dataset.giro && alta) {
    const id = t.dataset.giro;
    if (alta.giroId !== id) {
      const g = getGiro(id);
      const prevName = (document.getElementById('biz-name') || {}).value;
      alta.giroId = id;
      alta.hours = hoursFromGiro(g);
      alta.services = g.defaultServices.map((s) => Object.assign({}, s));
      // Preserve people and independent management choices on giro changes.
      alta.brandColor = g.palette.acc;
      alta.logoDataUrl = null;
      if (!getPlan(alta.plan)) alta.plan = 'solo';
      if (prevName) alta.name = prevName;
    }
    render();
    return;
  }
  if (creating||alta?.mediaBusy) return;
  if(t.dataset.clearMedia&&alta?.mediaDrafts[t.dataset.clearMedia]){
    URL.revokeObjectURL(alta.mediaDrafts[t.dataset.clearMedia].preview);
    delete alta.mediaDrafts[t.dataset.clearMedia];render();return;
  }
  if (t.dataset.management && alta && alta.step===4) {
    capture(); alta.onboarding.management=t.dataset.management;
    if(t.dataset.management==='self'){alta.onboarding.adminName='';alta.onboarding.adminEmail='';}
    render();return;
  }
  if (t.dataset.plan && alta && alta.step === 1) {
    alta.plan = t.dataset.plan;
    if(alta.plan==='solo') alta.onboarding.management='self';
    render();
    return;
  }
  if (t.dataset.color && alta) {
    alta.brandColor = t.dataset.color;
    applyTheme(giro(), alta.brandColor);
    render();
    return;
  }
  if (t.hasAttribute('data-next')) { goNext(); return; }
  if (t.hasAttribute('data-back')) { back(); return; }
  if (t.hasAttribute('data-new')) { startAlta(); return; }
  if (t.hasAttribute('data-home')) {
    if(cuentaBusy)return;
    stopWait();
    mode = 'home';
    alta = null;
    clientAccount = null;
    cuentaPhase = 'datos';
    cuentaEmail = '';
    refresh();
    return;
  }
  if (t.dataset.copy) {
    copyText(t.dataset.copy).then((ok) => toast(ok ? 'Liga copiada' : 'No se pudo copiar'));
    return;
  }
  if (t.hasAttribute('data-add-svc') && alta) {
    capture();
    alta.services.push({ name: '', category: giro().categories[0], price: 200, durationMin: 45, note: '', icon: 'sparkle' });
    render();
    return;
  }
  if (t.hasAttribute('data-rm-svc') && alta) {
    capture();
    const row = t.closest('[data-svc]');
    const rows = Array.from(document.querySelectorAll('[data-svc]'));
    const idx = rows.indexOf(row);
    if (idx >= 0) alta.services.splice(idx, 1);
    render();
    return;
  }
  if (t.hasAttribute('data-add-person') && alta) {
    capture();
    const max = getPlan(alta.plan).maxStaff;
    const used = agendaCount();
    if (Number.isFinite(max) && used >= max) { showErr('Este plan ya no admite más personas en la agenda.'); return; }
    alta.staff.push({ name: '' });
    render();
    return;
  }
  if (t.hasAttribute('data-rm-person') && alta) {
    capture();
    const rows = Array.from(document.querySelectorAll('[data-person]'));
    const idx = rows.indexOf(t.closest('[data-person]'));
    if (rows.length <= 1 && !alta.onboarding.ownerAttends) { showErr('Tiene que quedar al menos una persona.'); return; }
    if (idx >= 0) alta.staff.splice(idx, 1);
    render();
    return;
  }
  if (t.dataset.proCommercial) {
    const id=t.dataset.proCommercial;
    openSheet('<div id="pro-commercial-master"></div><button type="button" class="btn ghost" data-sheet-no>Cerrar</button>');
    mountCommercialMaster(document.getElementById('pro-commercial-master'),data,id,async()=>{closeSheet();await refresh();});return;
  }
  if (t.dataset.consulta) { setConsulta(t.dataset.consulta); return; }
  if (t.dataset.remove) { askRemove(t.dataset.remove); return; }
  if (t.hasAttribute('data-reset-pruebas')) { resetPruebas(); return; }
});

document.getElementById('app').addEventListener('input', (e) => {
  if(e.target.id==='master-search'){masterFilters.query=e.target.value;masterFilters.focus=null;updateMasterBusinessFilter();return;}
  if (e.target.id === 'reset-confirm') {
    resetConfirm = e.target.value;
    const btn = document.querySelector('[data-reset-pruebas]');
    if (btn) {
      if (resetConfirm === 'BORRAR' && !resetBusy) btn.removeAttribute('disabled');
      else btn.setAttribute('disabled', 'disabled');
    }
    return;
  }
  if (!alta) return;
  if (e.target.id === 'biz-name' && !alta.slugTouched) {
    const slug = document.getElementById('biz-slug');
    if (slug) slug.value = slugify(e.target.value);
  }
  if (e.target.id === 'biz-slug') alta.slugTouched = true;
  if (e.target.id === 'color-free') {
    alta.brandColor = e.target.value;
    applyTheme(giro(), alta.brandColor);
    syncColorPicker(e.target, giro().accentChoices);
    const chosen = normColor(e.target.value);
    Array.prototype.forEach.call(document.querySelectorAll('.swatch[data-color]'), (btn) => {
      btn.classList.toggle('on', normColor(btn.getAttribute('data-color')) === chosen);
    });
  }
});

document.getElementById('app').addEventListener('submit', (e) => {
  if (e.target.id === 'cuenta-form') {
    e.preventDefault();
    sendLink();
  }
  if (e.target.id === 'otp-form') {
    e.preventDefault();
    if (!localPreview()) verifyCode();
  }
});

let logoSelection=0;
document.getElementById('app').addEventListener('change', async (e) => {
  if(e.target.id==='master-filter-plan'||e.target.id==='master-filter-status'){masterFilters[e.target.id==='master-filter-plan'?'plan':'status']=e.target.value;masterFilters.focus=null;updateMasterBusinessFilter();return;}
  if(e.target.hasAttribute('data-specialty-select')){const wrap=e.target.closest('[data-specialty]');wrap.querySelector('[data-specialty-custom]').hidden=e.target.value!=='__other';return;}
  if (e.target.id === 'team-owner-attends' && alta && alta.step===4) { capture(); if(!alta.onboarding.ownerAttends) alta.onboarding.ownerName=''; render(); return; }
  if (e.target.id === 'sa-on' || e.target.id === 'su-on') toggleDay(e.target);
  if (data.media && e.target.dataset.altaMedia && e.target.files?.[0] && alta?.step===5 && !alta.mediaBusy) {
    const target=alta,kind=e.target.dataset.altaMedia,file=e.target.files[0];target.mediaBusy=true;
    try{
      render();
      const blob=await (kind==='logo'?prepareLogo:prepareLocalPhoto)(file);
      if(alta!==target)return;
      if(target.mediaDrafts[kind])URL.revokeObjectURL(target.mediaDrafts[kind].preview);
      target.mediaDrafts[kind]={blob,preview:URL.createObjectURL(blob)};
      target.mediaBusy=false;render();
    }catch{target.mediaBusy=false;if(alta===target){render();showErr('No se pudo preparar la imagen. Prueba otra.');}}
    finally{target.mediaBusy=false;}
    return;
  }
  if (!data.media && e.target.id === 'logo-file' && e.target.files && e.target.files[0]) {
    const target=alta,selection=++logoSelection;
    try {
      const logo=await fileToLogo(e.target.files[0]);
      if(alta!==target||alta.step!==5||selection!==logoSelection)return;
      alta.logoDataUrl=logo;
      render();
    } catch(err) {
      if(alta===target&&alta.step===5&&selection===logoSelection)showErr('No se pudo preparar el logo. Prueba otra imagen compatible.');
    }
    return;
  }
  if (e.target.dataset.setPlan) setPlan(e.target.dataset.setPlan, e.target.value);
});

bindSheet(async (btn) => {
  if (btn.dataset.removeYes) {
    closeSheet();
    try {
      await data.remove(btn.dataset.removeYes);
    } catch (err) {
      toast(esc(err.message || 'No se pudo quitar.'));
      return;
    }
    toast(data.kind === 'supabase' ? 'Negocio quitado' : 'Negocio quitado de este aparato');
    await refresh();
  }
});

function masterAuthCopy() {
  return {
    eyebrow: 'Master',
    title: 'Entra para dar de alta',
    subtitle: 'Solo la cuenta master puede registrar un negocio. Después, en esta misma pantalla, se crea la cuenta del cliente.',
  };
}

function localPreview() {
  if (typeof location === 'undefined') return '';
  const host = location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') return '';
  return new URLSearchParams(location.search).get('vista') || '';
}

function showPreview(vista) {
  if (vista === 'entrada') {
    promptAuth(data, masterAuthCopy());
    return;
  }
  if (vista === 'nomaster' || vista === 'pendiente') {
    document.getElementById('app').innerHTML = renderNoMaster('master@ejemplo.com', vista === 'pendiente');
    return;
  }
  if (vista === 'cuenta' || vista === 'espera' || vista === 'espera-tiempo') {
    mode = 'cliente';
    cuentaPhase = vista === 'cuenta' ? 'datos' : vista;
    cuentaEmail = vista === 'cuenta' ? '' : 'cliente@ejemplo.com';
    render();
    return;
  }
  if (vista === 'giro' || vista === 'negocio' || vista === 'equipo' || vista === 'listo') {
    mode = 'wizard';
    alta = blank();
    clientAccount = { email: 'cliente@ejemplo.com', userId: '00000000-0000-4000-8000-000000000001' };
    if (vista === 'equipo') { alta.step=4; alta.plan='barberia'; alta.name='Salón de muestra'; }
    if (vista === 'negocio') {
      alta.step = 2;
      alta.name = 'Navaja Norte';
      alta.slug = 'navaja-norte';
      alta.address = 'Calle Ejemplo 120, Centro, Puebla';
    }
    if (vista === 'listo') {
      alta.step = 6;
      alta.name = 'Navaja Norte';
      alta.slug = 'navaja-norte';
      alta.saved = { business: { name: 'Navaja Norte', slug: 'navaja-norte', giroId: 'barberia' } };
      alta.mail = { sent: false, reason: 'not_configured' };
    }
    render();
  }
}

function stopWait() {
  waitToken += 1;
  if (waitTimer) {
    clearTimeout(waitTimer);
    waitTimer = null;
  }
  if (waitClock) {
    clearInterval(waitClock);
    waitClock = null;
  }
}

function finishWait(token) {
  if (token !== waitToken || cuentaPhase !== 'espera') return;
  if (waitClock) {
    clearInterval(waitClock);
    waitClock = null;
  }
  cuentaPhase = 'espera-tiempo';
  render();
  waitTimer = setTimeout(async function pollAfterTimeout() {
    if (token !== waitToken || mode !== 'cliente' || cuentaPhase !== 'espera-tiempo') return;
    try {
      const res = await data.provisionClient('status', { email: cuentaEmail });
      if (token !== waitToken || mode !== 'cliente' || cuentaPhase !== 'espera-tiempo') return;
      if (res && res.confirmed && res.userId) {
        advanceConfirmed(res, res.passwordPending
          ? 'Correo confirmado. Seguimos con el negocio. El cliente creará su contraseña en su teléfono.'
          : 'Correo confirmado. Seguimos con el negocio.');
        return;
      }
    } catch (_) { /* keep waiting for the code */ }
    if (token !== waitToken || mode !== 'cliente' || cuentaPhase !== 'espera-tiempo') return;
    waitTimer = setTimeout(pollAfterTimeout, POLL_MS);
  }, POLL_MS);
}

function advanceConfirmed(res, message) {
  stopWait();
  clientAccount = { email: (res && res.email) || cuentaEmail, userId: res.userId };
  mode = 'wizard';
  alta = blank();
  render();
  if (message) toast(message);
}

function beginWait() {
  stopWait();
  const token = waitToken;
  cuentaPhase = 'espera';
  const deadline = Date.now() + WAIT_MS;
  render();
  waitClock = setInterval(() => {
    if (token !== waitToken || cuentaPhase !== 'espera') return;
    if (Date.now() >= deadline) {
      if (waitClock) {
        clearInterval(waitClock);
        waitClock = null;
      }
      if (waitTimer) {
        clearTimeout(waitTimer);
        waitTimer = null;
      }
      waitTimer = setTimeout(() => finishWait(token), 700);
    }
  }, 1000);
  const tick = async () => {
    if (token !== waitToken || mode !== 'cliente' || (cuentaPhase !== 'espera' && cuentaPhase !== 'espera-tiempo')) return;
    try {
      const res = await data.provisionClient('status', { email: cuentaEmail });
      if (token !== waitToken || mode !== 'cliente' || (cuentaPhase !== 'espera' && cuentaPhase !== 'espera-tiempo')) return;
      if (res && res.unavailable) {
        stopWait();
        cuentaPhase = 'espera-tiempo';
        render();
        showErr(res.message || 'La revisión todavía no está activada en el servidor.');
        return;
      }
      if (res && res.confirmed && res.userId) {
        advanceConfirmed(res, res.passwordPending
          ? 'Correo confirmado. Seguimos con el negocio. El cliente creará su contraseña en su teléfono.'
          : 'Correo confirmado. Seguimos con el negocio.');
        return;
      }
      if (res && res.ok === false && res.message) showErr(res.message);
    } catch (err) {
      if (token !== waitToken) return;
    }
    if (token !== waitToken || mode !== 'cliente' || (cuentaPhase !== 'espera' && cuentaPhase !== 'espera-tiempo')) return;
    waitTimer = setTimeout(tick, POLL_MS);
  };
  waitTimer = setTimeout(tick, 1000);
}

function startAlta() {
  stopWait();
  if (data.kind === 'supabase') {
    mode = 'cliente';
    cuentaPhase = 'datos';
    cuentaEmail = '';
    clientAccount = null;
    alta = null;
    render();
    return;
  }
  mode = 'wizard';
  alta = blank();
  render();
}

function emailOk(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function sendLink() {
  if (cuentaBusy) return;
  const emailInput = document.getElementById('client-email');
  const email = (emailInput && emailInput.value || '').trim();
  if (!emailOk(email)) { showErr('Escribe un correo válido.'); return; }
  cuentaBusy = true;
  const button = document.querySelector('[data-testid="send-link"]');
  if (button) button.setAttribute('disabled', 'disabled');
  try {
    const res = await data.provisionClient('start', { email });
    if (!res || !res.ok) {
      showErr((res && res.message) || 'No se pudo mandar el correo.');
      return;
    }
    cuentaEmail = res.email || email;
    clientAccount = null;
    if (res.confirmed && res.userId) {
      advanceConfirmed(res, res.passwordChanged === false
        ? 'Esa cuenta ya estaba confirmada. No cambié la contraseña. Seguimos con el negocio.'
        : 'Correo confirmado. Seguimos con el negocio.');
      return;
    }
    beginWait();
    toast('Código solicitado. Puedes volver a negocios y retomar el alta después.');
  } catch (err) {
    showErr(err.message || 'No se pudo mandar el correo.');
  } finally {
    cuentaBusy = false;
    if (button && document.body.contains(button)) button.removeAttribute('disabled');
  }
}

async function verifyCode(passed) {
  if (cuentaBusy || !cuentaEmail) return;
  const input = document.getElementById('otp-code');
  const token = normalizeOtp(passed || (input && input.value));
  if (!otpOk(token)) { showErr('Escribe los 6 dígitos del correo.'); return; }
  if (input && input.value !== token) input.value = token;
  cuentaBusy = true;
  hideErr();
  const button = document.querySelector('[data-testid="verify-otp"]');
  const previousLabel = button ? button.textContent : '';
  if (button) {
    button.setAttribute('disabled', 'disabled');
    button.textContent = 'Confirmando código…';
  }
  if (input) input.setAttribute('readonly', 'readonly');
  try {
    const res = await data.provisionClient('verify', { email: cuentaEmail, token });
    if (!res || !res.ok) {
      showErr((res && res.message) || 'Ese código no coincide. Revisa los 6 dígitos e intenta de nuevo.');
      if (input) input.focus();
      return;
    }
    if (res.confirmed && res.userId) {
      advanceConfirmed(res, res.passwordPending
        ? 'Correo confirmado. Seguimos con el negocio. El cliente creará su contraseña en su teléfono.'
        : 'Correo confirmado. Seguimos con el negocio.');
      return;
    }
    showErr('Todavía no queda confirmado. Intenta de nuevo.');
  } catch (err) {
    showErr(err.message || 'No se pudo confirmar el código.');
  } finally {
    cuentaBusy = false;
    if (input && document.body.contains(input)) input.removeAttribute('readonly');
    if (button && document.body.contains(button)) {
      button.removeAttribute('disabled');
      button.textContent = previousLabel || 'Confirmar código';
    }
  }
}

async function resendLink() {
  if (cuentaBusy || !cuentaEmail) return;
  cuentaBusy = true;
  stopWait();
  try {
    const res = await data.provisionClient('resend', { email: cuentaEmail });
    if (!res || !res.ok) {
      cuentaPhase = 'espera-tiempo';
      render();
      showErr((res && res.message) || 'No se pudo volver a mandar el correo.');
      return;
    }
    if (res.confirmed && res.userId) {
      advanceConfirmed(res, 'Esa cuenta ya estaba confirmada. Seguimos con el negocio.');
      return;
    }
    toast(res.passwordPending ? 'Le mandamos el correo para crear su contraseña.' : 'Volvimos a mandar el código.');
    beginWait();
  } catch (err) {
    cuentaPhase = 'espera-tiempo';
    render();
    showErr(err.message || 'No se pudo volver a mandar el correo.');
  } finally {
    cuentaBusy = false;
  }
}

function resetSummaryMessage(deletedBusinesses, deletedUsers) {
  const biz = deletedBusinesses === 1 ? '1 negocio' : deletedBusinesses + ' negocios';
  const accounts = deletedUsers === 1 ? '1 cuenta de prueba' : deletedUsers + ' cuentas de prueba';
  return 'Se borraron ' + biz + ' y ' + accounts + '. Tu cuenta master sigue intacta.';
}

async function resetPruebas() {
  if (resetBusy || data.kind !== 'supabase') return;
  const input = document.getElementById('reset-confirm');
  const typed = input ? input.value : resetConfirm;
  if (typed !== 'BORRAR') {
    showErr('Escribe BORRAR para confirmar.');
    return;
  }
  resetBusy = true;
  resetSummaryText = '';
  render();
  try {
    const res = await data.resetMasterPruebas('BORRAR');
    if (!res || !res.ok) {
      resetBusy = false;
      render();
      showErr((res && res.message) || 'No se pudieron borrar los negocios de prueba.');
      return;
    }
    resetConfirm = '';
    resetBusy = false;
    resetSummaryText = resetSummaryMessage(res.deletedBusinesses || 0, res.deletedUsers || 0);
    await refresh();
    toast(resetSummaryText);
  } catch (err) {
    resetBusy = false;
    render();
    showErr(err.message || 'No se pudieron borrar los negocios de prueba.');
  }
}

async function boot() {
  const vista = localPreview();
  if (vista) { showPreview(vista); return; }
  if (data.kind === 'blocked') { showBlocked(data.message); return; }
  if (data.kind === 'supabase') {
    try {
      const session = await data.session();
      if (!session.user) {
        const user = await promptAuth(data, masterAuthCopy());
        if (!user) return;
        accountEmail = user.email || '';
      } else {
        accountEmail = session.user.email || '';
      }
      const master = await data.isMaster();
      if (!master.ok) {
        document.getElementById('app').innerHTML = renderNoMaster(accountEmail, master.pending);
        return;
      }
      applyAdminTheme();
      document.body.classList.add('admin-context');
    } catch (err) {
      showBlocked(err.message || 'No se pudo entrar.');
      return;
    }
  }
  await refresh();
  if(masterTab==='sistema')readProviders();
  if(masterTab==='ajustes')readHistory();
}

boot();


