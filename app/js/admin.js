/**
 * Alta de negocio. La usa la cuenta master.
 * Sin Supabase, los negocios viven en este aparato.
 * Con Supabase, el master entra, registra al cliente en esta misma pantalla
 * y el negocio queda a nombre de esa cuenta, no de la master.
 */
import { mailNoteHtml, renderCuenta, renderNoMaster } from './alta-cuenta.js?v=ab2f72d350';
import { mountAltaOtp, normalizeOtp, otpOk } from './alta-otp.js?v=38d3f001bd';
import { hoursEditor, hoursError, personRow, readHours, toggleDay, durOptions, catOptions, colorPickerHtml, syncColorPicker, normColor } from './bits.js?v=36e1dcddff';
import { destroyMap, mountPlaceEditor, placeEditorHtml } from './place.js?v=e7912d51dc';
import { promptAuth, showBlocked } from './auth.js?v=20270101prod';
import { createData } from './data/index.js?v=20261231resetoff';
import {masterLeadsFrame,mountMasterLeads} from './master-leads.js?v=20261231leads';
import { applyTheme, bindSheet, closeSheet, copyText, fileToLogo, openSheet, toast } from './dom.js?v=dee1b89adc';
import { mascotHtml } from './brand.js?v=2357325906';
import { GIROS, getGiro } from './giros/index.js?v=3251423e05';
import { ic } from './icons.js?v=9435651878';
import { msgShareClient, msgShareOwner, waHref } from './messages.js?v=5d6d731a5f';
import { getPlan, planNameHtml, planPriceLine, PLANS, staffRoom } from './plans.js?v=1509bb6e36';
import { clientBookUrl, ownerAgendaUrl } from './paths.js?v=e00f3d57f0';
import { esc, hoursFromGiro, initials, slugify, uid } from './util.js?v=4eeeb7f0e3';
import { prepareLogo, prepareLocalPhoto } from './team/brand-media.js?v=7adf3f81ea';
import { onboardingDefaults, buildTeam, planFits, renderTeamFields, specialtyPicker, readSpecialty } from './team/onboarding.js?v=ab12d88fff';
import { readPermissionPicker } from './admin-permissions.js?v=a4732b06b2';

import {masterBottomNav,masterBreadcrumb,masterTabFromSearch,applyAdminTheme,setAdminTheme,renderAdminAppearance} from './admin-chrome.js?v=20270101prod';
import {masterDashboardModel,masterPlanMix} from './master-dashboard.js?v=20270101prod';

const data = createData();
let masterAuthorized=false;
const masterTab=masterTabFromSearch(location.search);
const selectedPlan=new URLSearchParams(location.search).get('plan')||'all';
const STEPS = 6;
let list = [];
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
  const cards=PLANS.map(p=>'<button type="button" class="choice'+(alta.plan===p.id?' on':'')+'" data-plan="'+p.id+'" data-testid="plan-'+p.id+'"><span class="t"><b>'+(p.id==='barberia'?'Team':planNameHtml(p))+'</b><small>'+esc(p.points[0])+'</small></span><span class="radio">'+(alta.plan===p.id?ic('check',13,'#fff'):'')+'</span></button>').join('');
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


function masterShell(tab,content){
  const add='<button type="button" class="btn primary sm" data-new data-testid="new-business">'+ic('plus',17)+'Nueva alta</button>';
  return '<div class="scroll"><main class="master-shell">'+masterBreadcrumb(tab,undefined,true)+'<header class="md-header"><div class="md-header-main"><h1>Panel maestro</h1><p class="md-account">'+(accountEmail?esc(accountEmail):'Cuenta master')+'</p></div><div class="md-header-actions">'+((tab==='inicio'||tab==='negocios')?'<button class="md-refresh" type="button" data-refresh-master aria-label="Actualizar dashboard">'+ic('arrows-clockwise',20)+'</button>'+add:'')+'</div></header>'+content+masterBottomNav(tab,true)+'</main></div>';
}
function activateMasterChrome(active){
  document.body.classList.toggle('master-dashboard',active);
  document.body.classList.toggle('admin-context',active);
  if(active)applyAdminTheme();
}
function masterHomeContent(){
  const active=list.filter(b=>b.planStatus==='activo').length,paused=list.filter(b=>b.planStatus==='consulta').length,team=list.filter(b=>b.plan==='barberia').length;
  const cards=[['Registros visibles',list.length,'storefront','hero'],['Activos',active,'check-circle',''],['Pausados',paused,'clock',''],['Plan Team',team,'users','']];
  const kpis='<section class="md-kpis" aria-label="Indicadores">'+cards.map(([label,n,icon,tone])=>'<article class="md-kpi '+tone+'"><div class="md-kpi-top"><span class="md-icon">'+ic(icon,20)+'</span></div><strong>'+n.toLocaleString('es-MX')+'</strong><span>'+esc(label)+'</span></article>').join('')+'</section>';
  const model=masterDashboardModel({businesses:list});
  model.plans=model.plans.filter(p=>p.id!=='pro'||p.count>0);
  return kpis+'<div class="md-layout">'+masterPlanMix(model)+'<section class="md-card"><div class="md-section-head"><h2>Negocios</h2></div><p class="md-caption">Registros de los negocios que puedes consultar con esta cuenta.</p><a class="btn outline" href="/alta/?tab=negocios">Gestionar negocios</a><a class="btn outline" href="/alta/?tab=leads">Consultar leads</a></section></div>';
}
function filterMasterCards(){
  const search=document.getElementById('prod-master-search');if(!search)return;
  const term=search.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const plan=document.getElementById('prod-master-plan')?.value||'all';let count=0;
  for(const node of document.querySelectorAll('.master-shell .biz')){
    const row=list.find(b=>b.id===node.dataset.id);const hay=String([row?.name,row?.slug,row?.giroId].join(' ')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    node.hidden=!(row&&(plan==='all'||row.plan===plan)&&(!term||hay.includes(term)));if(!node.hidden)count++;
  }
  const empty=document.getElementById('prod-master-empty');if(empty)empty.hidden=count!==0;
}

function renderLeadOnly(scopes,master){
  const app=document.getElementById('app');
  if(master){activateMasterChrome(true);document.title='Temporu Admin · Leads';app.innerHTML=masterShell('leads','<div class="ml-live">'+masterLeadsFrame()+'</div>');mountMasterLeads(app.querySelector('#master-leads'),{data,scopes});return;}
  app.innerHTML='<div class="scroll"><main class="pad ml-live"><div class="ml-top">'+(master?'<a class="btn outline sm" href="/alta/">Volver a Inicio</a>':'')+'<button class="btn ghost sm" type="button" data-sign-out>Cerrar sesión</button></div>'+masterLeadsFrame()+'</main></div>';
  mountMasterLeads(app.querySelector('#master-leads'),{data,scopes});
}
function renderHome() {
  const cards = list.map((b) => {
    const g = getGiro(b.giroId);
    const owner = ownerUrl(b.slug);
    const book = bookUrl(b.slug);
    const paused = b.planStatus === 'consulta';
    return '<article class="biz" data-testid="business-card" data-id="' + esc(b.id) + '">'
      + '<header><div><h2>' + esc(b.name) + '</h2><div class="meta">' + esc(g.label) + ' · ' + planNameHtml(b.plan) + (paused ? ' · pausado' : '') + '</div></div>'
      + '<div class="mark" style="width:42px;height:42px">' + esc(initials(b.name)) + '</div></header>'
      + '<div class="f" style="margin-top:12px"><label for="plan-' + esc(b.id) + '">Plan</label><div class="inp"><select id="plan-' + esc(b.id) + '" data-set-plan="' + esc(b.id) + '" data-testid="plan-select">'
      + PLANS.map((p) => '<option value="' + p.id + '"' + (p.id === b.plan ? ' selected' : '') + '>' + esc(p.id === 'barberia' ? 'Team' : p.name) + '</option>').join('')
      + '</select></div></div>'
      + '<div class="actions">'
      + '<a class="btn primary sm" href="' + esc(owner) + '">' + ic('calendar-dots', 18) + (data.kind === 'supabase' ? 'Liga del administrador' : 'Abrir agenda') + '</a>'
      + '<a class="btn outline sm" href="' + esc(book) + '">' + ic('link', 18) + 'Página de clientes</a>'
      + '<button type="button" class="btn outline sm" data-consulta="' + esc(b.id) + '" data-testid="modo-consulta">'
      + (paused ? ic('check', 16) + 'Reactivar negocio' : ic('eye', 16) + 'Pausar negocio') + '</button>'
      + '<button type="button" class="btn ghost sm" data-remove="' + esc(b.id) + '">' + ic('trash', 16)
      + (data.kind === 'supabase' ? 'Quitar negocio' : 'Quitar de este aparato') + '</button>'
      + '</div></article>';
  }).join('');
  if(masterAuthorized){
    if(masterTab==='inicio')return masterShell('inicio',masterHomeContent());
    if(masterTab==='ajustes')return masterShell('ajustes',renderAdminAppearance()+'<section class="md-card"><h2>Cuenta</h2><p class="md-caption">Gestiona tu sesión de Temporu.</p><button class="btn ghost" type="button" data-sign-out data-testid="sign-out">Cerrar sesión</button></section>');
    const filters='<div class="md-filter-panel"><div class="md-search">'+ic('magnifying-glass',19)+'<input id="prod-master-search" type="search" aria-label="Buscar negocio" placeholder="Buscar negocio"></div><div class="md-selects"><label>Plan<select id="prod-master-plan"><option value="all">Todos</option><option value="solo"'+(selectedPlan==='solo'?' selected':'')+'>Solo</option><option value="barberia"'+(selectedPlan==='barberia'?' selected':'')+'>Team</option></select></label></div></div>';
    return masterShell('negocios','<div class="md-section-head"><h2>Negocios</h2></div>'+filters+'<div class="md-business-list">'+cards+'</div><p class="md-empty md-production-empty" id="prod-master-empty"'+(list.length?' hidden':'')+'>No hay negocios para mostrar.</p>');
  }
  return '<div class="scroll"><div class="pad" style="padding-top:calc(28px + var(--sat))"><div class="hello">' + mascotHtml(48, 'mascot-negocios', 'poses/general-maletin.webp')
    + '<div class="copy"><div class="eyebrow">Para quien instala</div>'
    + '<h1 class="h1" style="margin-top:8px">Alta de negocio</h1></div></div>'
    + '<p class="sub">' + (data.kind === 'supabase'
      ? 'Entraste como master' + (accountEmail ? ' (' + esc(accountEmail) + ')' : '') + '. El negocio queda a nombre del correo del cliente, no de esta cuenta. Aquí solo ves los que diste de alta.'
      : 'Aquí das de alta los negocios de este aparato. El dueño no ve esta pantalla: abre directo su agenda, con todo ya configurado.')
    + '</p>'
    + (data.kind === 'supabase' ? '<a class="btn outline" href="/alta/?tab=leads" style="margin:12px 0">Leads</a>' : '')
    + (cards || '<div class="empty">' + (data.kind === 'supabase' ? 'Todavía no das de alta ningún negocio con esta cuenta.' : 'Todavía no hay negocios en este aparato.') + '</div>')
    + '<div class="btn-row"><button type="button" class="btn primary" data-new data-testid="new-business">' + ic('plus', 18) + 'Nueva alta</button>'
    + (data.kind === 'supabase' ? '<button type="button" class="btn ghost" data-sign-out data-testid="sign-out">Cerrar sesión</button>' : '')
    + '</div>'
    + '</div></div>';
}


function render() {
  destroyMap();
  activateMasterChrome(masterAuthorized&&mode==='home');
  const app = document.getElementById('app');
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
    if(masterAuthorized&&masterTab==='negocios')filterMasterCards();
  }
  document.title = masterAuthorized&&mode==='home'?'Temporu Admin · Panel maestro':'Temporu · Alta';
}

async function refresh() {
  list = await data.list();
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
  if(masterAuthorized&&mode==='home'&&t.hasAttribute('data-refresh-master')){t.disabled=true;refresh().catch(()=>{toast('No se pudo actualizar.');t.disabled=false;});return;}
  if(masterAuthorized&&mode==='home'&&t.dataset.masterFilterPlan){location.assign('/alta/?tab=negocios&plan='+encodeURIComponent(t.dataset.masterFilterPlan));return;}
  if(masterAuthorized&&mode==='home'&&t.dataset.masterTab==='negocios'){location.assign('/alta/?tab=negocios');return;}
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
  if (t.dataset.consulta) { setConsulta(t.dataset.consulta); return; }
  if (t.dataset.remove) { askRemove(t.dataset.remove); return; }
});

document.getElementById('app').addEventListener('input', (e) => {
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
document.getElementById('app').addEventListener('input',e=>{if(masterAuthorized&&e.target.id==='prod-master-search')filterMasterCards();});
document.getElementById('app').addEventListener('change', async (e) => {
  if(masterAuthorized&&e.target.id==='prod-master-plan'){filterMasterCards();return;}
  if(masterAuthorized&&e.target.name==='admin-theme'){if(setAdminTheme(e.target.value)){const status=document.querySelector('[data-theme-status]');if(status)status.textContent='Apariencia guardada.';}return;}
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
    toast('Listo. Que te dicte el código de 6 dígitos.');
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
        const scopes=await data.commercialLeadScopes().catch(()=>[]);
        if(Array.isArray(scopes)&&scopes.length){renderLeadOnly(scopes,false);return;}
        document.getElementById('app').innerHTML = renderNoMaster(accountEmail, master.pending);
        return;
      }
      masterAuthorized=true;
      if(masterTab==='leads'){renderLeadOnly(null,true);return;}
    } catch (err) {
      showBlocked(err.message || 'No se pudo entrar.');
      return;
    }
  }
  refresh();
}

boot();
