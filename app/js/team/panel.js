// Absence return history release.
import {clientCitaUrl} from '../paths.js?v=e00f3d57f0';
import {msgConfirm,waHref} from '../messages.js?v=5d6d731a5f';
import {contactErrors,fieldFeedback,pendingButton,mailStatus} from '../booking-feedback.js?v=11045699ca';
import {openAbsenceManager} from '../absence-management.js?v=20261230f1';
import {mountFinanceManager,mayViewFinance,financeButtons} from './finance-panel.js?v=20261230f5';
import { esc, addDays, longDate, t12, hhmm, firstName } from '../util.js?v=4eeeb7f0e3';
import { ic } from '../icons.js?v=9435651878';
import {roleAvatar} from './role-avatar.js?v=c73b3ba3dc';
import { applyTheme, toast } from '../dom.js?v=dee1b89adc';
import { getGiro } from '../giros/index.js?v=3251423e05';
import { chooseMembership, effectivePermissions, agendaProjection, mayCancel, mayBook, mayReschedule } from './access.js?v=561b849608';
import { mountSettingsManager, mayViewSettings } from './settings-panel.js?v=20261230f5';
import { mountAvailabilityManager, mayViewAvailability } from './availability-panel.js?v=20261230f5';
import { mountServiceManager, mayViewServices } from './services-panel.js?v=20261230f5';
import { mountStaffManager, mayViewStaff } from './staff-panel.js?v=20261230f5';
import { mountClientManager } from './clients-panel.js?v=20261230f5';
import { nearStartText, cityClock, newEditor, moveEditor, renderEditor, validateEditor, validateSavedAppointment, mutationFeedback, clientPageProjection, renderClientPicker } from './agenda-editor.js?v=20261230f1';
import { createTourHost } from '../tour.js?v=ced689454a';

import {appointmentTimeAttributes,refreshElapsedCards,appointmentTimeEnded} from '../agenda-time.js?v=20261229c4';
import {createAgendaRefresh,bindAgendaPolling,refreshButton,setRefreshBusy,renderAtScroll,sameAgenda} from '../agenda-refresh.js?v=20261229f5';

import {createAgendaNotifications,notificationButton} from '../agenda-notifications.js?v=20261230f5';
// The notification feed excludes activity by the signed-in actor on the server.

const app=()=>document.getElementById('app');
const frame=html=>'<div class="scroll"><div class="pad team-pad">'+html+'</div></div>';
const quit='<button type="button" class="btn ghost" data-team-quit>Cerrar sesión</button>';
const safeColor=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:'var(--ink)';
const clock=m=>Number.isInteger(m)&&m>=0&&m<=1440?(m===1440?'12:00 a.m.':t12(hhmm(m))):'—';
function heading(name,label,spinning=false,unread=0) {
  return '<div class="topbar">'+roleAvatar('admin',null,40)+'<div class="who"><b>'+esc(name)+'</b><small>'+esc(label)+'</small></div>'+refreshButton('data-team-refresh',spinning)+notificationButton(unread)+'</div>';
}
function routeTo(slug) {
  const url=new URL(location.href);
  url.searchParams.set('n',slug);
  location.assign(url.href);
}
function choosePage() {
  const url=new URL(location.href);url.searchParams.delete('n');
  // Explicit selector is required even for a single active membership.
  if(url.searchParams.has('proLocal')) {url.searchParams.delete('proLocal');url.searchParams.delete('proPanel');url.searchParams.delete('team');}
  else url.searchParams.set('team','select');
  location.assign(url.href);
}
function signOut(data) {
  app().innerHTML=frame('<h1 class="h1">Cerrando sesión…</h1>');
  return data.signOut().then(()=>location.reload()).catch(()=>{
    app().innerHTML=frame('<h1 class="h1">No se pudo cerrar sesión</h1><p class="sub">Intenta de nuevo.</p>'+quit);
    app().querySelector('[data-team-quit]').onclick=e=>{e.stopPropagation();signOut(data);};
  });
}
export function mountMembershipPicker(data,route,invites) {
  const root=app(); applyTheme(getGiro('barberia'),null);
  let busy=false;
  function render(message='') {
    root.innerHTML=frame('<div class="eyebrow">Temporu</div><h1 class="h1">Tus negocios</h1>'
      +(route.unavailable?'<p class="sub">Esta liga no está disponible para tu cuenta.</p>':'')
      +(message?'<p class="err">'+esc(message)+'</p>':'')
      +(route.list.length?route.list.map(m=>'<button class="row" type="button" data-team-open="'+esc(m.id)+'"'+(m.suspended?' disabled':'')+'><span class="t"><span class="n">'+esc(m.name)+'</span><span class="d">'+(m.suspended?'Acceso suspendido':m.role==='owner'?'Dueño':'Administrador')+'</span></span></button>').join(''):'<p class="sub">No hay negocios disponibles.</p>')
      +(invites.length?'<h2 class="h2">Invitaciones pendientes</h2>'+invites.map(i=>'<button class="btn outline" type="button" data-team-accept="'+esc(i.id)+'">Aceptar invitación a '+esc(i.business_name)+'</button>').join(''):'')
      +quit);
  }
  root.addEventListener('click',async e=>{
    const t=e.target.closest('button');if(!t||busy)return;
    if(t.hasAttribute('data-team-quit')){await signOut(data);return;}
    const m=route.list.find(x=>x.id===t.dataset.teamOpen&&!x.suspended);
    if(m){routeTo(m.slug);return;}
    const i=invites.find(x=>x.id===t.dataset.teamAccept);
    if(!i)return;
    busy=true;t.disabled=true;
    try{await data.team.accept(i.id); choosePage();}
    catch{render('No se pudo aceptar. Recarga para verificar si el acceso ya se concedió.');}
    finally{busy=false;}
  });
  render();
}
export function renderAdminAgenda({member,agenda,date,filter,perms,confirmId,message,spinning=false,unread=0,absenceAvailable=false}) {
  const b=agenda.business,giro=getGiro(b.giro_id);
  const people=agenda.staff.filter(s=>s.active);
  const staffName=id=>agenda.staff.find(s=>s.id===id)?.name||'';
  const color=id=>safeColor(agenda.staff.find(s=>s.id===id)?.color);
  const rows=[];
  for(const a of agenda.appointments) {
    if(filter!=='all'&&a.staff_id!==filter)continue;
    const ca=a.status==='cancelada',ended=appointmentTimeEnded(a.date||date,a.end_min,a.status);
    let action='';
    if(!ended&&mayCancel(perms,agenda,a)){
      action=confirmId===a.id
        ? '<div class="btn-row"><button type="button" class="btn danger sm" data-team-cancel="'+esc(a.id)+'">Confirmar cancelación</button><button type="button" class="btn outline sm" data-team-back>Volver</button></div>'
        : '<button class="btn ghost sm" type="button" data-team-confirm="'+esc(a.id)+'">Cancelar cita</button>';
    }
    if(!ended&&confirmId!==a.id&&mayReschedule(perms,agenda,a))action+='<button class="btn ghost sm" type="button" data-team-move="'+esc(a.id)+'">Cambiar horario</button>';
    const html='<div class="ap"><div class="tm">'+clock(a.start_min)+'</div><div class="ln"></div><div class="card'+(ca?' cancel':'')+'"'+appointmentTimeAttributes(a.date||date,a.end_min,a.status)+' style="border-left-color:'+color(a.staff_id)+'"><div><div class="c">'+esc(a.client_name)+'</div>'
      +(ca?'<span class="pill bad">Cancelada</span>':'')+(a.example?'<span class="pill">Ejemplo</span>':'')
      +'<div class="s">'+esc(a.service_name)+' · '+clock(a.start_min)+' a '+clock(a.end_min)+'</div>'+action+'</div><div class="who">'+roleAvatar('professional',giro.id,32)+esc(firstName(a.staff_name||staffName(a.staff_id)))+'</div></div></div>';
    rows.push({m:a.start_min,html});
  }
  for(const v of agenda.blocks) {
    if(filter!=='all'&&v.staff_id!=null&&v.staff_id!==filter)continue;
    const label=v.kind==='dia'?'Día libre':v.kind==='comida'?'Comida':'Bloqueado';
    rows.push({m:v.kind==='dia'?-1:v.start_min,html:'<div class="ap"><div class="tm">'+(v.kind==='dia'?'—':clock(v.start_min))+'</div><div class="ln"></div><div class="card"><div><div class="c">'+label+' · '+esc(v.staff_id?staffName(v.staff_id):'Todo el equipo')+'</div><div class="s">'+(v.kind==='dia'?'Todo el día':clock(v.start_min)+' a '+clock(v.end_min))+'</div></div></div></div>'});
  }
  rows.sort((a,b)=>a.m-b.m);
  const filterButton=(id,name)=>'<button type="button" class="'+(filter===id?'on':'')+'" data-team-filter="'+esc(id)+'">'+esc(name)+'</button>';
  return (b.read_only?'<div class="banner">'+ic('info',18)+'<div><strong>Modo consulta</strong>El plan no permite cambios.</div></div>':'')
    +'<div class="scroll pad-nav" data-tour="admin-home">'+heading(b.name,giro.kicker+' · Administrador',spinning,unread)+'<div class="pad">'
    +'<div data-tour="agenda-day" data-tour-home="1"><div class="hd-row"><div><div class="eyebrow">Agenda</div><h1 class="h1" style="font-size:26px">'+esc(longDate(date))+'</h1></div><div class="datenav"><button type="button" data-team-shift="-1" aria-label="Día anterior">'+ic('caret-left',16)+'</button><button type="button" data-team-shift="1" aria-label="Día siguiente">'+ic('caret-right',16)+'</button></div></div>'
    +'<div class="stats" style="grid-template-columns:repeat(2,1fr)"><div class="st"><div class="k">Citas</div><div class="v">'+agenda.appointments.filter(a=>a.status!=='cancelada').length+'</div></div><div class="st"><div class="k">'+esc(giro.vocab.staffMany)+'</div><div class="v">'+people.length+'</div></div></div>'
    +(mayBook(perms,agenda)&&date>=cityClock().date?'<div class="btn-row"><button type="button" class="btn primary" data-tour="new-appt" data-team-new>'+ic('plus',18)+' '+esc(giro.vocab.newAppointment)+'</button>'+(date===cityClock().date?'<button type="button" class="btn outline" data-team-walk>'+esc(giro.vocab.walkInShort)+'</button>':'')+'</div>':'')
    +(absenceAvailable&&perms.has('agenda.view')?'<button type="button" class="btn outline sm abs-entry" data-team-absence>'+ic('calendar-x',18)+' Gestionar ausencias</button>':'')
    +'<div class="filters">'+filterButton('all','Todos')+people.map(s=>filterButton(s.id,s.name)).join('')+'</div>'
    +(message?'<p class="sub" role="status">'+esc(message)+'</p>':'')
    +(rows.length?'<div class="tl" data-tour="appt-card">'+rows.map(x=>x.html).join('')+'</div>':'<div class="empty"><p>Sin citas este día.</p></div>')
    +'</div>'
    +financeButtons(perms)+(mayViewSettings(perms)?'<button type="button" class="btn outline" data-tour="admin-brand" data-team-manage-settings>Perfil y marca</button>':'')+(mayViewAvailability(perms)?'<button type="button" class="btn outline" data-tour="admin-hours" data-team-manage-availability>Horarios y bloqueos</button>':'')+(mayViewServices(perms)?'<button type="button" class="btn outline" data-tour="admin-services" data-team-manage-services>'+(perms.has('prices.manage')?'Servicios y precios':'Servicios')+'</button>':'')+(mayViewStaff(perms)?'<button type="button" class="btn outline" data-tour="admin-staff" data-team-manage-staff>Gestionar '+esc(giro.vocab.staffMany.toLowerCase())+'</button>':'')+(perms.has('clients.manage')?'<button type="button" class="btn outline" data-team-manage-clients>Gestionar clientes</button>':'')+'<button type="button" class="btn outline" data-team-help>Ayuda</button><button type="button" class="btn ghost" data-team-select>Cambiar negocio</button>'+quit+'</div></div>';
}
export function mountAdmin(data,member,userId,proContext=null) {
  const root=app();
  const proParams=new URL(location.href).searchParams;
  if(proContext?.role==='general_manager'){
    const banner=document.createElement('div');banner.className='pro-local-context pro-local-manager';
    const a=document.createElement('a');a.href='/app/?pro='+encodeURIComponent(proContext.brand)+'&proTab=locations';
    a.innerHTML=ic('arrow-left',20)+'<span><b>Volver a Temporu Pro</b><small>Gestionando '+esc(proContext.localName||member.name)+' · Gerente general</small></span>'+ic('storefront',23);
    banner.append(a);root.before(banner);
  }
  let initialAbsence=proParams.get('absenceCase');
  let initialPanel=proParams.has('proLocal')?({equipo:'data-team-manage-staff',bloqueos:'data-team-manage-availability',servicios:'data-team-manage-services'}[proParams.get('proPanel')]||null):null;
  function openInitialPanel(){if(!initialPanel)return;const panel=initialPanel;initialPanel=null;root.querySelector('['+panel+']')?.click();}
  let renderEpoch=0;
  let date=cityClock().date,filter='all',agenda=null,perms=new Set(),confirmId=null,editor=null,clientPage=null,clientCursors=[],clientQuery='',clientMode=false,busy=false,request=0,disposed=false,note='',helpMode=false,created=null;
  const notifications=createAgendaNotifications({data,bid:member.id,root,global:proContext?.role==='general_manager',canRead:()=>Boolean(agenda&&!disposed&&perms.has('agenda.view'))});
  const tour=createTourHost({
    getContext:()=>({
      role:'admin',
      plan:'barberia',
      permissions:[...perms],
      surface:'admin',
      online:true,
      userId:userId||'admin',
      businessId:member.id,
      hasAppointments:Boolean(agenda&&agenda.appointments.some(a=>a.status!=='cancelada')),
    }),
    navigate:async()=>{
      if(helpMode){helpMode=false;render();}
      if(clientMode||editor){clientMode=false;editor=null;clientPage=null;render();}
    },
    onStop:()=>{if(helpMode)showHelp();},
  });
  function showHelp(){
    helpMode=true;
    root.innerHTML=frame('<div class="eyebrow">Ayuda</div><h1 class="h1">Cómo usar tu acceso</h1>'
      +tour.helpHtml()
      +'<div class="chart"><h3>Reportar un problema</h3><p class="sub">Envíanos un reporte técnico desde Temporu.</p><button type="button" class="btn outline" data-report-problem="team">Reportar un problema</button></div><div class="chart"><h3>Contacto directo</h3><p class="sub">¿Tienes dudas sobre tu agenda? Escríbenos directo.</p><div class="btn-row"><a class="btn primary" href="https://wa.me/525669281878" target="_blank" rel="noopener">'+ic('whatsapp-logo',18)+'Escribir por WhatsApp</a><a class="btn outline" href="mailto:hola@temporu.com">hola@temporu.com</a></div></div>'
      +'<div class="chart"><h3>Próximamente</h3><p class="sub">Aquí encontrarás preguntas frecuentes y guías paso a paso para aprovechar mejor tu agenda.</p></div>'
      +'<button type="button" class="btn outline" data-team-help-back>Volver a la agenda</button>');
  }
  function clear(message) { agenda=null;perms=new Set();confirmId=null;editor=null;clientPage=null;clientCursors=[];
    root.innerHTML=frame('<h1 class="h1">'+esc(message)+'</h1><button type="button" class="btn outline" data-team-refresh>Actualizar</button><button type="button" class="btn outline" data-report-problem="team">Reportar un problema</button><button type="button" class="btn ghost" data-team-select>Cambiar negocio</button>'+quit);}
  function render(){renderEpoch++;if(helpMode){showHelp();return;}
    if(created){
      const c=created,r=c.receipt,service=r?.service_name||c.service,staff=r?.staff_name||c.staff;
      const detail=(label,value)=>value?'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>':'';
      const link=r?.code&&/^\d{10}$/.test(r.whatsapp||'')?waHref(r.whatsapp,msgConfirm({name:r.business_name},{clientName:r.client_name,date:r.date,start:hhmm(r.start_min)},service,staff,clientCitaUrl(r.code))):null;
      root.innerHTML=frame('<div class="booking-success">'+ic('check',22)+' Cita generada</div><h1 class="h1">'+esc(r?.client_name||c.name)+'</h1><dl class="booking-receipt">'+detail('Servicio',service)+detail('Profesional',staff)+detail('Fecha',longDate(c.date))+detail('Horario',clock(c.start)+(c.end?' a '+clock(c.end):''))+detail('Sucursal',r?.business_name||member.name)+detail('Dirección',r?.address)+detail('Referencia',r?.reference_code)+detail('Precio',typeof r?.price_mxn==='number'?'$'+r.price_mxn.toLocaleString('es-MX'):null)+'</dl><p class="note" id="team-created-mail" role="status">'+esc(c.mail)+'</p>'+(c.receiptError?'<p class="helper">La cita está guardada. No se pudieron cargar los datos para compartir.</p>':'')+(link?'<a class="btn outline" href="'+esc(link)+'" target="_blank" rel="noopener">'+ic('whatsapp-logo',18)+' Compartir por WhatsApp</a>':'')+'<button type="button" class="btn primary" data-team-created-close>Cerrar</button>');return;
    }
    if(agenda)root.innerHTML=clientPage?renderClientPicker(clientPage,note,clientCursors.length>1,clientQuery,typeof data.team.bookingClientSearch==='function'):editor?renderEditor(editor,agenda,note):renderAdminAgenda({member,agenda,date,filter,perms,confirmId,message:note,spinning:agendaRefresh.busy,unread:notifications.unread,absenceAvailable:typeof data.absenceList==='function'});updateEditorValidity();if(tour.isActive())tour.refresh();}

  async function readAccess(id) {
    const access=chooseMembership(await data.team.businesses(),member.id);
    if(id!==request||disposed)return null;
    if(access.kind!=='admin')throw new Error('access');
    const p=effectivePermissions(await data.team.permissions(member.id,userId));
    if(id!==request||disposed)return null;
    return p;
  }
  async function readDay(wanted,id) {
    const p=await readAccess(id);
    if(!p)return null;
    if(!p.has('agenda.view'))throw new Error('view');
    const a=agendaProjection(await data.team.agenda(member.id,wanted),member.id,wanted);
    return id!==request||disposed?null:{a,p};
  }
  async function refresh() {
    if(disposed||busy||created)return;
    const id=++request,wanted=date;
    clear('Cargando agenda…');
    try {
      const p=await readAccess(id);
      if(!p)return;
      if(!p.has('agenda.view')){
        if(!p.has('clients.manage')&&!mayViewStaff(p)&&!mayViewServices(p)&&!mayViewAvailability(p)&&!mayViewSettings(p)&&!mayViewFinance(p))throw Error('view');
        perms=p;root.innerHTML=frame('<div data-tour="admin-home">'+roleAvatar('admin',null,40)+'<h1 class="h1">'+esc(member.name)+'</h1><p class="sub">No tienes acceso a la agenda.</p>'+(p.has('clients.manage')?'<button type="button" class="btn primary" data-team-manage-clients>Gestionar clientes</button>':'')+financeButtons(p)+(mayViewSettings(p)?'<button type="button" class="btn outline" data-tour="admin-brand" data-team-manage-settings>Perfil y marca</button>':'')+(mayViewAvailability(p)?'<button type="button" class="btn outline" data-tour="admin-hours" data-team-manage-availability>Horarios y bloqueos</button>':'')+(mayViewServices(p)?'<button type="button" class="btn outline" data-tour="admin-services" data-team-manage-services>'+(p.has('prices.manage')?'Servicios y precios':'Servicios')+'</button>':'')+(mayViewStaff(p)?'<button type="button" class="btn outline" data-tour="admin-staff" data-team-manage-staff>Gestionar profesionales</button>':'')+'<button type="button" class="btn outline" data-team-help>Ayuda</button><button type="button" class="btn ghost" data-team-select>Cambiar negocio</button>'+quit+'</div>');openInitialPanel();if(!clientMode)tour.maybeAutoStart();return;
      }
      const a=agendaProjection(await data.team.agenda(member.id,wanted),member.id,wanted);
      if(id!==request||disposed)return;
      const read={a,p};
      agenda=read.a;perms=read.p;
      if(filter!=='all'&&!agenda.staff.some(s=>s.active&&s.id===filter))filter='all';
      applyTheme(getGiro(agenda.business.giro_id),null);
      document.title=agenda.business.name+' · Temporu';render();void notifications.refresh();
      if(initialAbsence&&data.absenceList){const id=initialAbsence;initialAbsence=null;openAbsenceManager({data,bid:member.id,multiBranch:Boolean(proContext)||member.plan==='pro',staff:agenda.staff.filter(s=>s.active!==false),canWrite:!agenda.business.read_only&&perms.has('agenda.manage')&&perms.has('availability.manage'),initialCase:id,onClose:()=>{void refresh();}});}
      openInitialPanel();if(!helpMode&&!clientMode)tour.maybeAutoStart();
    }catch{if(id===request&&!disposed)clear('No se pudo abrir la agenda o tu acceso cambió.');}
  }
  async function cancel(id) {
    const a=agenda?.appointments.find(x=>x.id===id);
    if(busy||confirmId!==id||!mayCancel(perms,agenda,a))return;
    busy=true;++request;clear('Guardando…');
    try {await data.team.cancel(member.id,a.id,a.updated_at);if(data.sendAppointmentUpdate)void data.sendAppointmentUpdate({business:member.id,appointment:a.id});note='Cita cancelada.';}
    catch {note='No se confirmó el cambio. Se actualizará la agenda; revisa antes de repetir.';}
    finally{busy=false;if(!disposed)await refresh();}
  }
  function captureEditor(){
    if(!editor)return;
    for(const [selector,key] of [['team-ed-name','name'],['team-ed-phone','phone'],['team-ed-email','email'],['team-ed-service','serviceId'],['team-ed-staff','staffId'],['team-ed-start','startMin']]){
      const input=root.querySelector('#'+selector);if(input)editor[key]=input.value;
    }
  }
  function updateEditorValidity(){
    if(!editor||!agenda||clientPage||busy)return;
    captureEditor();
    const warning=root.querySelector('#team-near-start');
    if(warning){warning.textContent=nearStartText(editor.date,editor.startMin);warning.hidden=!warning.textContent;}
    const form={name:root.querySelector('#team-ed-name'),phone:root.querySelector('#team-ed-phone'),email:root.querySelector('#team-ed-email')};
    if(editor.kind==='book'){
      const errors=contactErrors(editor.name,editor.phone,editor.email,{optional:editor.source==='sincita',emailOptional:true,existingName:!!editor.clientId,existingPhone:!!editor.clientHasPhone});
      for(const k of Object.keys(form))fieldFeedback(form[k],errors[k]);
    }
    const btn=root.querySelector('[data-team-editor-save]');
    if(btn){try{if(editor.uncertain)throw Error('uncertain');validateEditor(editor,agenda,perms);btn.disabled=false;}catch{btn.disabled=true;}}
  }
  function showTeamCreated(saved,payload,draft){
    created={name:draft.clientLabel||draft.name||'Cliente sin cita',date:payload.date,start:payload.startMin,end:saved.end_min,service:agenda?.services.find(x=>x.id===payload.serviceId)?.name,staff:agenda?.staff.find(x=>x.id===saved.staff_id)?.name,mail:payload.email?'Enviando confirmación por correo…':'No se registró correo.'};
    editor=null;render();
    if(data.team.bookingReceipt){
      const target=created;
      Promise.resolve().then(()=>data.team.bookingReceipt(member.id,saved.id)).then(r=>{if(created===target&&r?.id===saved.id){target.receipt=r;render();}}).catch(()=>{if(created===target){target.receiptError=true;render();}});
    }
    if(payload.email&&data.sendCitaConfirmacion){
      const target=created;
      Promise.resolve(data.sendCitaConfirmacion({business:member.id,appointment:saved.id})).then(result=>{
        if(created===target){created.mail=mailStatus(result);const status=root.querySelector('#team-created-mail');if(status)status.textContent=created.mail;}
      }).catch(()=>{if(created===target){created.mail=mailStatus(null);render();}});
    }else if(payload.email){created.mail=mailStatus(null);render();}
  }
  async function loadEditorDay(wanted){
    if(!editor||busy)return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(wanted)||wanted<cityClock().date){note='Selecciona una fecha vigente.';render();return;}
    captureEditor();const draft={...editor,date:wanted,startMin:''};
    const id=++request;busy=true;clear('Buscando horarios…');
    try{
      const read=await readDay(wanted,id);if(!read)return;
      const permitted=draft.kind==='book'?mayBook(read.p,read.a):mayReschedule(read.p,read.a,draft.original);
      if(!permitted)throw new Error('access');
      agenda=read.a;perms=read.p;editor=draft;note='';render();
    }catch{if(!disposed&&id===request)clear('No se pudo abrir la agenda o tu acceso cambió.');}
    finally{busy=false;}
  }
  async function loadClients(cursors=[null],query=clientQuery){
    const after=cursors.at(-1);
    if(!editor||editor.kind!=='book'||busy||!mayBook(perms,agenda))return;
    captureEditor();const draft={...editor};const id=++request;
    busy=true;clear('Consultando clientes…');
    try{
      const read=await readDay(draft.date,id);
      if(!read||!mayBook(read.p,read.a))throw Error('access');
      const rows=clientPageProjection(await (data.team.bookingClientSearch?data.team.bookingClientSearch(member.id,query,after,50):data.team.clients(member.id,after,50)));
      if(id!==request||disposed)return;
      agenda=read.a;perms=read.p;editor=draft;clientPage=rows;clientCursors=cursors;clientQuery=query;note='';render();
    }catch{if(id===request&&!disposed)clear('No se pudo consultar clientes o tu acceso cambió.');}
    finally{busy=false;}
  }
  async function saveEditor(){
    if(busy||!editor||!agenda||editor.uncertain)return;
    captureEditor();let payload;
    try{payload=validateEditor(editor,agenda,perms);}catch(err){note=err.message;render();return;}
    if(payload.exceptional&&(!data.team.bookException||!confirm('¿Confirmas la cita fuera del horario comercial a las '+clock(payload.startMin)+'? El horario público no cambia.')))return;
    const kind=editor.kind,target=editor.date,draft={...editor};busy=true;const id=++request;
    const finish=pendingButton(root.querySelector('[data-team-editor-save]'),kind==='book'?'Generando cita…':'Guardando cambio…');
    try{
      const saved=kind==='book'?await (payload.exceptional?data.team.bookException(payload):data.team.book(payload)):await data.team.reschedule(payload);
      validateSavedAppointment(saved,payload,kind);
      date=target;
      if(kind==='book'){showTeamCreated(saved,payload,draft);return;}
      if(data.sendAppointmentUpdate)void data.sendAppointmentUpdate({business:member.id,appointment:saved.id||payload.id});
      date=cityClock().date;note='Horario actualizado.';busy=false;await refresh();
    }catch(err){
      date=target;
      try{
        const read=await readDay(target,id);
        if(!read)throw Error('access');
        agenda=read.a;perms=read.p;
        if(kind==='book'){
          const saved=agenda.appointments.find(x=>x.id===payload.requestId);
          if(saved){validateSavedAppointment(saved,payload,kind);showTeamCreated(saved,payload,draft);return;}
        }
        editor={...draft,uncertain:true};note=mutationFeedback(err,kind);
      }catch{editor={...draft,uncertain:true};note='No pudimos verificar si se guardó. Vuelve a la agenda antes de repetir.';finish();const btn=root.querySelector('[data-team-editor-save]');if(btn)btn.disabled=true;return;}
      render();
    }finally{busy=false;finish();if(!created)updateEditorValidity();}
  }

  root.addEventListener('click',async e=>{
    const t=e.target.closest('button');if(!t||busy||disposed||clientMode)return;
    if(t.hasAttribute('data-team-created-close')&&created){created=null;note='';await refresh();return;}
    if(created)return;
    if(t.hasAttribute('data-team-quit')){disposed=true;++request;clear('Cerrando sesión…');await signOut(data);return;}
    if(t.hasAttribute('data-team-select')){disposed=true;++request;clear('Cargando…');choosePage();return;}
    if(tour.handleHelpClick(e))return;
    if(t.hasAttribute('data-team-help')){showHelp();return;}
    if(t.hasAttribute('data-team-help-back')){helpMode=false;note='';refresh();return;}
    if(t.hasAttribute('data-team-absence')&&agenda&&data.absenceList){openAbsenceManager({data,bid:member.id,multiBranch:Boolean(proContext)||member.plan==='pro',staff:agenda.staff.filter(s=>s.active!==false),canWrite:!agenda.business.read_only&&perms.has('agenda.manage')&&perms.has('availability.manage'),onClose:()=>{void refresh();}});return;}
    if(t.hasAttribute('data-notifications-open')){notifications.show();return;}
    if(t.hasAttribute('data-team-refresh')){if(!agenda){note='';refresh();}else void agendaRefresh.run(true);return;}
    if(t.dataset.teamShift){date=addDays(date,Number(t.dataset.teamShift));note='';refresh();return;}
    if(['reports','income'].includes(t.dataset.teamFinance)&&perms.has(t.dataset.teamFinance==='reports'?'finance.reports':'finance.income')){
      clientMode=true;++request;clear('Cargando información…');
      mountFinanceManager({root,data,member,userId,mode:t.dataset.teamFinance,onBack:()=>{clientMode=false;note='';refresh();}});return;
    }
    if(t.hasAttribute('data-team-manage-settings')&&mayViewSettings(perms)){
      clientMode=true;++request;clear('Cargando ajustes…');
      mountSettingsManager({root,data,member,userId,onBack:()=>{clientMode=false;note='';refresh();}});return;
    }
    if(t.hasAttribute('data-team-manage-availability')&&mayViewAvailability(perms)){
      const ro=agenda?.business.read_only??null,giro=agenda?.business.giro_id||null;
      clientMode=true;++request;clear('Cargando disponibilidad…');
      mountAvailabilityManager({root,data,member,userId,readOnly:ro,giroId:giro,onBack:()=>{clientMode=false;note='';refresh();}});return;
    }
    if(t.hasAttribute('data-team-manage-services')&&mayViewServices(perms)){
      const ro=agenda?.business.read_only??null,giro=agenda?.business.giro_id||null;
      clientMode=true;++request;clear('Cargando servicios…');
      mountServiceManager({root,data,member,userId,readOnly:ro,giroId:giro,onBack:()=>{clientMode=false;note='';refresh();}});return;
    }
    if(t.hasAttribute('data-team-manage-staff')&&mayViewStaff(perms)){
      const ro=agenda?.business.read_only??null,giro=agenda?.business.giro_id||null;
      clientMode=true;++request;clear('Cargando equipo…');
      mountStaffManager({root,data,member,userId,readOnly:ro,giroId:giro,onBack:()=>{clientMode=false;note='';refresh();}});return;
    }
    if(t.hasAttribute('data-team-manage-clients')&&perms.has('clients.manage')){
      const ro=agenda?.business.read_only??null;clientMode=true;++request;clear('Cargando clientes…');
      mountClientManager({root,data,member,userId,readOnly:ro,onBack:()=>{clientMode=false;note='';refresh();}});return;
    }
    if(!agenda)return;
    if(editor){
      if(clientPage){
        if(t.hasAttribute('data-team-clients-search')){await loadClients([null],String(root.querySelector('#team-client-query')?.value||'').trim());return;}
        if(t.hasAttribute('data-team-clients-back')){clientPage=null;clientCursors=[];render();return;}
        if(t.hasAttribute('data-team-clients-next')&&clientPage.length===50){await loadClients([...clientCursors,clientPage.at(-1).id]);return;}
        if(t.hasAttribute('data-team-clients-prev')&&clientCursors.length>1){await loadClients(clientCursors.slice(0,-1));return;}
        const c=clientPage.find(x=>x.id===t.dataset.teamClientId);
        if(c){
          if(data.team.bookingClientContact){
            busy=true;const finish=pendingButton(t,'Consultando…');
            try{const contact=await data.team.bookingClientContact(member.id,c.id);if(contact?.id!==c.id)throw Error('contact');editor.email=contact.email||'';editor.clientHasPhone=/^\d{10}$/.test(contact.whatsapp||'');}
            catch{note='No se pudo consultar el contacto. Intenta de nuevo.';render();return;}
            finally{busy=false;finish();}
          }else{editor.email='';editor.clientHasPhone=c.hasPhone;}
          editor.clientId=c.id;editor.clientLabel=c.name;editor.name='';editor.phone='';clientPage=null;clientCursors=[];note='';render();
        }
        return;
      }
      if(t.hasAttribute('data-team-clients')){await loadClients([null],'');return;}
      if(t.hasAttribute('data-team-client-clear')){delete editor.clientId;delete editor.clientLabel;delete editor.clientHasPhone;editor.email='';editor.phone='';note='';render();return;}
      if(t.hasAttribute('data-team-editor-back')){note='';refresh();return;}
      if(t.hasAttribute('data-team-editor-save'))await saveEditor();
      return;
    }
    if((t.hasAttribute('data-team-new')||t.hasAttribute('data-team-walk'))&&mayBook(perms,agenda)){
      const source=t.hasAttribute('data-team-walk')?'sincita':'local';
      if(date<cityClock().date||source==='sincita'&&date!==cityClock().date)return;
      try{editor=newEditor(agenda,date,source);editor.allowExceptional=typeof data.team.bookException==='function';note='';confirmId=null;render();}
      catch{note='No se pudo iniciar la cita. Actualiza la agenda.';render();}
      return;
    }
    if(t.dataset.teamMove){
      const a=agenda.appointments.find(a=>a.id===t.dataset.teamMove);
      if(mayReschedule(perms,agenda,a)){editor=moveEditor(agenda,date,a);note='';confirmId=null;render();}
      return;
    }
    if(t.dataset.teamFilter){filter=t.dataset.teamFilter;confirmId=null;render();return;}
    if(t.hasAttribute('data-team-back')){confirmId=null;render();return;}
    if(t.dataset.teamConfirm&&mayCancel(perms,agenda,agenda.appointments.find(a=>a.id===t.dataset.teamConfirm))){confirmId=t.dataset.teamConfirm;render();return;}
    if(t.dataset.teamCancel)await cancel(t.dataset.teamCancel);
  });
  root.addEventListener('input',()=>updateEditorValidity());
  root.addEventListener('focusout',e=>{if(/^team-ed-(name|phone|email)$/.test(e.target.id||'')){e.target.dataset.touched='1';updateEditorValidity();}});
  root.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='team-client-query'){e.preventDefault();if(!busy)void loadClients([null],e.target.value.trim());}});

  root.addEventListener('change',e=>{
    if(!editor||busy||disposed)return;
    if(e.target.id==='team-ed-exception'){captureEditor();editor.exceptional=e.target.checked;editor.startMin='';note='';render();return;}
    if(e.target.id==='team-ed-date'){loadEditorDay(e.target.value);return;}
    if(['team-ed-service','team-ed-staff'].includes(e.target.id)){captureEditor();editor.startMin='';note='';render();}
    else if(e.target.id==='team-ed-start')updateEditorValidity();
  });
  // Refresh in place only on the actual agenda. Keep an editor, cancellation
  // confirmation, help, or management panel intact; recheck server permissions.
  const agendaRefresh=createAgendaRefresh({
    context:()=>agenda&&!disposed&&!busy&&!clientMode&&!created&&!editor&&!clientPage&&!confirmId&&!helpMode
      &&!tour.isActive()&&document.visibilityState==='visible'
      &&document.getElementById('sheetbg')?.hidden!==false
      ?member.id+':'+date+':'+request+':'+renderEpoch:null,
    load:async()=>{
      const p=await readAccess(request);
      if(!p||!p.has('agenda.view'))throw new Error('access');
      void notifications.refresh();
      const a=agendaProjection(await data.team.agenda(member.id,date),member.id,date);
      return {a,p};
    },
    apply:({a,p})=>{
      const previousPerms=[...perms].sort(),nextPerms=[...p].sort();
      if(sameAgenda(agenda,a)&&sameAgenda(previousPerms,nextPerms))return;
      agenda=a;perms=p;
      if(filter!=='all'&&!agenda.staff.some(person=>person.active&&person.id===filter))filter='all';
      renderAtScroll(root,render);
    },
    onBusy:value=>setRefreshBusy(root,value),
    onManual:ok=>toast(ok?'Agenda actualizada':'No se pudo actualizar. Intenta de nuevo.'),
    onError:error=>{if(error?.message==='access'){++request;clear('No se pudo abrir la agenda o tu acceso cambió.');}},
  });
  const stopPolling=bindAgendaPolling(agendaRefresh,{onWake:()=>refreshElapsedCards(root)});
  window.addEventListener('pagehide',event=>{if(!event.persisted)stopPolling();});
  refresh();
}



