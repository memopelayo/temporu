import {esc,longDate,hhmm,t12} from './util.js?v=4eeeb7f0e3';
import {openSheet,closeSheet} from './dom.js?v=dee1b89adc';
import {ic} from './icons.js?v=9435651878';

const kinds={new:'Nueva reservación',rescheduled:'Cambio de horario',cancelled:'Cita cancelada',announcement:'Comunicado de Temporu',agenda:'Actividad de agenda',alert:'Alerta operativa',absence:'Ausencia de profesional',absence_accepted:'Cliente aceptó el cambio',absence_response:'Cliente solicita otra alternativa'};
const kindIcons={new:'calendar-plus',rescheduled:'clock',cancelled:'calendar-x',announcement:'chat-circle-text',agenda:'calendar-plus',alert:'bell',absence:'calendar-x',absence_accepted:'checks',absence_response:'chat-circle-text'};
let nextNotificationOwner=0;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeNotifications(value) {
  if(!value||!Number.isSafeInteger(Number(value.unread))||Number(value.unread)<0||!Array.isArray(value.items))throw Error('No se pudo consultar notificaciones');
  const items=value.items.filter(row=>row&&uuid.test(row.id)&&Object.hasOwn(kinds,row.kind)&&typeof row.is_read==='boolean'&&(!['announcement','alert','absence','agenda'].includes(row.kind)||(typeof row.title==='string'&&typeof row.body==='string')));
  return {unread:Number(value.unread),items};
}
export function notificationButton(unread=0) {
  const count=Number(unread)||0;
  return '<button type="button" class="agenda-notifications'+(count?' has-unread':'')+'" data-notifications-open aria-label="Notificaciones'+(count?', '+count+' sin leer':'')+'" title="Notificaciones">'
    +'<svg class="agenda-notification-bell" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/></svg>'
    +'<span class="agenda-notification-count"'+(count?'':' hidden')+'>'+(count>99?'99+':count||'')+'</span></button>';
}
function time(min){return Number.isInteger(min)&&min>=0&&min<1440?t12(hhmm(min)):'';}
function eventDate(value){
  if(typeof value!=='string')return '';
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return '';
  return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(date);
}
const actorRoles={owner:'Dueño',admin:'Administrador',administrator:'Administrador',local_admin:'Administrador de sucursal',general_manager:'Gerente general'};
function notificationContext(row){
  if(row.event_origin==='public')return 'Cliente · Liga pública';
  if(row.event_origin==='internal')return [row.actor_name,actorRoles[row.actor_role]].filter(Boolean).filter((s,i,a)=>a.indexOf(s)===i).join(' · ')||'Equipo';
  if(row.event_origin==='system')return 'Actividad de la agenda';
  return '';
}
function notificationTitle(row){
  if(row.outside_hours===true)return 'Cita fuera de horario';
  if(row.kind==='new'&&row.event_origin==='internal')return row.appointment_source==='sincita'?'Atención sin cita registrada':'Nueva cita registrada';
  return kinds[row.kind];
}
function notificationRow(row,showAlert=false,busy=false){
  const announcement=row.kind==='announcement',alert=row.kind==='alert'||row.kind==='absence',agenda=row.kind==='agenda',message=announcement||alert||agenda;
  const date=/^\d{4}-\d{2}-\d{2}$/.test(row.appointment_date||'')?longDate(row.appointment_date):'';
  const timestamp=[date,time(row.start_min)].filter(Boolean).join(' · ');
  const detail=[row.client_name,row.service_name].filter(Boolean).join(' · ');
  const published=eventDate(row.event_at);
  const context=[row.local_name,notificationContext(row)].filter(Boolean).join(' · ');
  return '<article class="agenda-notification-row kind-'+row.kind+(row.is_read?'':' unread')+'">'
    +'<span class="agenda-notification-icon" aria-hidden="true">'+ic(kindIcons[row.kind],20)+'</span><div class="agenda-notification-content">'
    +(announcement?'<span class="agenda-notification-source">Temporu'+(row.priority==='high'?' · Importante':'')+'</span>':(alert||agenda)?'<span class="agenda-notification-source">'+esc(row.local_name||'Sucursal')+(row.priority==='high'?' · Alta prioridad':'')+'</span>':context?'<span class="agenda-notification-source">'+esc(context)+'</span>':'')
    +'<b>'+esc(message?row.title:notificationTitle(row))+'</b>'
    +(message?'<p class="agenda-notification-body">'+esc(row.body)+'</p>':(detail?'<p>'+esc(detail)+'</p>':''))
    +(!message&&timestamp?'<small>'+esc(timestamp)+'</small>':'')
    +(published?'<time class="agenda-notification-date">'+esc(published)+'</time>':'')
    +(alert&&showAlert?'<button type="button" class="btn outline sm pw-notice-detail" data-notifications-alert="'+esc(row.id)+'">Ver alerta</button>':'')
    +(!row.is_read?'<button type="button" class="btn outline sm agenda-notification-single" style="margin-top:8px" data-notifications-read="'+esc(row.id)+'"'+(busy?' disabled':'')+'>'+ic('check',16)+'Marcar como leída</button>':'')
    +'</div><i class="agenda-notification-dot" aria-hidden="true"></i></article>';
}
export function notificationPanel(feed,{loading=false,error='',busy=false,available=true,global=false,showAlert=false,showRead=false,ownerKey=''}={}) {
  const allItems=feed?.items||[],items=allItems.filter(row=>row.is_read===showRead);
  const unread=feed?.unread||0;
  return '<section data-notifications-panel data-notifications-owner="'+esc(ownerKey)+'" aria-label="Notificaciones" class="agenda-notification-panel"><div class="agenda-notification-heading"><div><h3>Notificaciones</h3>'
    +(available&&!loading&&!error?'<p class="agenda-notification-summary" aria-live="polite">'+unread+' sin leer</p>':'')
    +'</div><button type="button" class="agenda-notification-close" data-notifications-close aria-label="Cerrar notificaciones">'+ic('x',20)+'</button></div>'
    +(!available?'<p class="sub">Las notificaciones están disponibles en la agenda en línea.</p>':'')
    +(error?'<p class="err" role="status">'+esc(error)+'</p><button type="button" class="btn outline sm" data-notifications-retry>Reintentar</button>':'')
    +(loading&&!items.length?'<p class="sub" role="status">Consultando notificaciones…</p>':'')
    +(available&&!loading&&!error&&!items.length?'<div class="agenda-notification-empty"><span>'+ic(showRead?'checks':'bell',26)+'</span><b>'+(showRead?'No hay notificaciones leídas':allItems.length?'Estás al día':'Todavía no hay notificaciones')+'</b><p>'+(showRead?'Aquí se conservan tus notificaciones leídas recientes.':allItems.length?'No tienes notificaciones pendientes.':global?'Aquí verás la actividad y las alertas relevantes para tu función.':'Aquí verás la actividad de tu agenda y los comunicados de Temporu.')+'</p></div>':'')
    +(items.length?'<div class="agenda-notification-list">'+items.map(row=>notificationRow(row,showAlert,busy)).join('')+'</div>':'')
    +(items.some(r=>!r.is_read)?'<button type="button" class="btn outline sm agenda-notification-ack" data-notifications-ack'+(busy?' disabled':'')+'>'+ic('checks',18)+'Marcar visibles como leídas</button>':'')+(available&&!loading&&!error?'<button type="button" class="btn ghost sm" data-notifications-view'+(busy?' disabled':'')+'>'+ic(showRead?'arrow-left':'clock-counter-clockwise',17)+(showRead?'Volver a pendientes':'Ver leídas recientes')+'</button>':'')+'</section>';
}
export function notificationAckIds(items,onlyId=null){return items.filter(r=>!r.is_read&&(!onlyId||r.id===onlyId)).map(r=>r.id);}
export function createAgendaNotifications({data,bid,root,canRead=()=>true,global=false,onAlert=null}){
  let feed={unread:0,items:[]},request=0,loading=false,busy=false,error='',showRead=false;
  const ownerKey=String(++nextNotificationOwner);
  const available=typeof data.team?.notificationFeed==='function';
  const opened=()=>canRead()&&document.getElementById('sheetbg')?.querySelector('[data-notifications-owner="'+ownerKey+'"]');
  function badge(){
    root.querySelectorAll('[data-notifications-open]').forEach(button=>{
      const count=feed.unread,span=button.querySelector('.agenda-notification-count');
      button.setAttribute('aria-label','Notificaciones'+(count?', '+count+' sin leer':''));
      const previous=Number(button.dataset.noticeCount||0);
      if(count>previous&&button.classList.contains('has-unread')){
        button.classList.remove('has-unread');void button.offsetWidth;
      }
      button.classList.toggle('has-unread',count>0);button.dataset.noticeCount=String(count);
      span.hidden=!count;span.textContent=count>99?'99+':count||'';
    });
  }
  function paint(focus=false){
    if(!canRead())return;
    badge();
    const panel=opened();
    if(panel){
      panel.outerHTML=notificationPanel(feed,{loading,error,busy,available,global,showAlert:!!onAlert,showRead,ownerKey});
      if(focus)opened()?.querySelector('[data-notifications-close]')?.focus();
    }
  }
  async function refresh(){
    if(!available||!canRead()||loading||busy)return;
    const id=++request;loading=true;
    try{
      const next=normalizeNotifications(await data.team.notificationFeed(bid));
      if(id!==request||!canRead())return;
      feed=next;error='';
    }catch(e){
      if(id!==request||!canRead())return;
      if(e?.code==='42501')feed={unread:0,items:[]};
      error='No se pudieron consultar las notificaciones.';
    }finally{if(id===request){loading=false;paint();}}
  }
  function show(){
    if(!canRead())return;
    error='';showRead=false;openSheet(notificationPanel(feed,{loading:available,busy,error,available,global,showAlert:!!onAlert,showRead,ownerKey}));
    opened()?.querySelector('[data-notifications-close]')?.focus();
    void refresh();
  }
  function close(){
    if(!opened())return;
    closeSheet();root.querySelector('[data-notifications-open]')?.focus();
  }
  async function ack(onlyId=null){
    if(!available||!canRead()||busy||!opened())return;
    const ids=notificationAckIds(feed.items,onlyId);
    if(!ids.length)return;
    const id=++request;loading=false;busy=true;error='';paint();
    try{
      const next=normalizeNotifications(await data.team.notificationAck(bid,ids));
      if(id===request&&canRead())feed=next;
    }catch(e){
      if(id===request&&canRead()){if(e?.code==='42501')feed={unread:0,items:[]};error='No se pudieron marcar como leídas. Intenta de nuevo.';}
    }finally{if(id===request){busy=false;paint();}}
  }
  document.getElementById('sheetbg')?.addEventListener('click',event=>{
    if(!opened())return;
    const button=event.target.closest('button');
    if(button?.hasAttribute('data-notifications-alert')&&onAlert){const id=button.dataset.notificationsAlert;const kind=feed.items.find(x=>x.id===id)?.kind;close();onAlert(id,kind);return;}
    if(button?.hasAttribute('data-notifications-close'))close();
    if(button?.hasAttribute('data-notifications-retry'))void refresh();
    if(button?.hasAttribute('data-notifications-view')&&!busy){showRead=!showRead;paint();return;}
    if(button?.hasAttribute('data-notifications-read')){void ack(button.dataset.notificationsRead);return;}
    if(button?.hasAttribute('data-notifications-ack'))void ack();
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&opened())close();});
  return {refresh,show,get unread(){return feed.unread;}};
}

