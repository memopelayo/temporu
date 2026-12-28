import {esc,longDate,hhmm,t12} from './util.js?v=4eeeb7f0e3';
import {openSheet,closeSheet} from './dom.js?v=dee1b89adc';
import {ic} from './icons.js?v=9435651878';

const kinds={new:'Nueva reservación',rescheduled:'Cambio de horario',cancelled:'Cita cancelada'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeNotifications(value) {
  if(!value||!Number.isSafeInteger(Number(value.unread))||Number(value.unread)<0||!Array.isArray(value.items))throw Error('No se pudo consultar notificaciones');
  const items=value.items.filter(row=>uuid.test(row.id)&&Object.hasOwn(kinds,row.kind)&&typeof row.is_read==='boolean');
  return {unread:Number(value.unread),items};
}
export function notificationButton(unread=0) {
  const count=Number(unread)||0;
  return '<button type="button" class="agenda-notifications" data-notifications-open aria-label="Notificaciones'+(count?', '+count+' sin leer':'')+'" title="Notificaciones">'
    +'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/></svg>'
    +'<span class="agenda-notification-count"'+(count?'':' hidden')+'>'+(count>99?'99+':count||'')+'</span></button>';
}
function time(min){return Number.isInteger(min)&&min>=0&&min<1440?t12(hhmm(min)):'';}
export function notificationPanel(feed,{loading=false,error='',busy=false,available=true}={}) {
  const items=feed?.items||[];
  const unread=feed?.unread||0;
  return '<section data-notifications-panel aria-label="Notificaciones"><div class="hd-row"><h3>Notificaciones</h3><button type="button" class="agenda-notification-close" data-notifications-close aria-label="Cerrar notificaciones">'+ic('x',20)+'</button></div>'
    +(!available?'<p class="sub">Las notificaciones están disponibles en la agenda en línea.</p>':'')
    +(error?'<p class="err" role="status">'+esc(error)+'</p><button type="button" class="btn outline sm" data-notifications-retry>Reintentar</button>':'')
    +(loading&&!items.length?'<p class="sub" role="status">Consultando notificaciones…</p>':'')
    +(available&&!loading&&!error&&!items.length?'<p class="sub">Todavía no hay notificaciones nuevas.</p>':'')
    +(items.length?'<p class="sub">'+unread+' sin leer</p><div class="agenda-notification-list">'+items.map(row=>{
      const date=/^\d{4}-\d{2}-\d{2}$/.test(row.appointment_date||'')?longDate(row.appointment_date):'';
      const timestamp=[date,time(row.start_min)].filter(Boolean).join(' · ');
      const detail=[row.client_name,row.service_name].filter(Boolean).join(' · ');
      return '<div class="agenda-notification-row'+(row.is_read?'':' unread')+'"><i class="agenda-notification-dot" aria-hidden="true"></i><div><b>'+kinds[row.kind]+'</b>'+(detail?'<p>'+esc(detail)+'</p>':'')+(timestamp?'<small>'+esc(timestamp)+'</small>':'')+'</div></div>';
    }).join('')+'</div>':'')
    +(items.some(r=>!r.is_read)?'<button type="button" class="btn outline sm" data-notifications-ack'+(busy?' disabled':'')+'>Marcar visibles como leídas</button>':'')+'</section>';
}
export function createAgendaNotifications({data,bid,root,canRead=()=>true}){
  let feed={unread:0,items:[]},request=0,loading=false,busy=false,error='';
  const available=typeof data.team?.notificationFeed==='function';
  const opened=()=>document.getElementById('sheetbg')?.querySelector('[data-notifications-panel]');
  function badge(){
    root.querySelectorAll('[data-notifications-open]').forEach(button=>{
      const count=feed.unread,span=button.querySelector('.agenda-notification-count');
      button.setAttribute('aria-label','Notificaciones'+(count?', '+count+' sin leer':''));
      span.hidden=!count;span.textContent=count>99?'99+':count||'';
    });
  }
  function paint(focus=false){
    badge();
    const panel=opened();
    if(panel){
      panel.outerHTML=notificationPanel(feed,{loading,error,busy,available});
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
    error='';openSheet(notificationPanel(feed,{loading:available,busy,error,available}));
    opened()?.querySelector('[data-notifications-close]')?.focus();
    void refresh();
  }
  function close(){
    if(!opened())return;
    closeSheet();root.querySelector('[data-notifications-open]')?.focus();
  }
  async function ack(){
    if(!available||!canRead()||busy||!opened())return;
    const ids=feed.items.filter(r=>!r.is_read).map(r=>r.id);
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
    if(button?.hasAttribute('data-notifications-close'))close();
    if(button?.hasAttribute('data-notifications-retry'))void refresh();
    if(button?.hasAttribute('data-notifications-ack'))void ack();
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&opened())close();});
  return {refresh,show,get unread(){return feed.unread;}};
}
