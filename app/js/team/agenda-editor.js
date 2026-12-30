import {professionalHoursAllow} from '../availability.js?v=20261230f1';
import { esc, hhmm, t12 } from '../util.js?v=4eeeb7f0e3';
import { getGiro } from '../giros/index.js?v=3251423e05';
import { mayBook, mayReschedule } from './access.js?v=561b849608';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fmt = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function cityClock(now=new Date()) {
 const parts=Object.fromEntries(fmt.formatToParts(now).map(p=>[p.type,p.value]));
 return {date:parts.year+'-'+parts.month+'-'+parts.day,minute:Number(parts.hour)*60+Number(parts.minute)};
}
function validDate(date){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return false;
 const d=new Date(date+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===date;
}
function mins(s){
 if(typeof s!=='string'||!/^\d{2}:\d{2}$/.test(s))return -1;
 const [h,m]=s.split(':').map(Number);return (h<=23&&m<=59||h===24&&m===0)?h*60+m:-1;
}
export function startsInMinutes(date,start,now=cityClock()){
 if(date!==now.date||start===''||start==null)return null;
 const at=typeof start==='number'||/^\d+$/.test(String(start))?Number(start):mins(start);
 const delta=at-now.minute;return Number.isInteger(at)&&at>=0&&delta>=0&&delta<=15?delta:null;
}
export function nearStartText(date,start,now=cityClock()){const m=startsInMinutes(date,start,now);return m===null?'':m===0?'La cita comienza ahora.':'La cita comienza en '+m+(m===1?' minuto.':' minutos.');}
const overlap=(a,b,c,d)=>[a,b,c,d].every(Number.isInteger)&&a<d&&c<b;
export function availableStarts(agenda,date,staffId,duration,ignoreId=null,now=cityClock()){
 if(!validDate(date)||date<now.date||agenda.business.read_only||!Number.isInteger(duration)||duration<1||duration>480)return [];
 const active=agenda.staff.filter(s=>s.active&&UUID.test(s.id)&&(staffId==='any'||s.id===staffId));
 const dow=new Date(date+'T00:00:00Z').getUTCDay();
 const h=agenda.business.hours.find(h=>h.dow===dow);
 if(!h||h.closed||!active.length)return [];
 const open=mins(h.open),close=mins(h.close);if(open<0||close<=open)return [];
 const out=[];
 for(let t=open;t+duration<=close;t+=15){
  if(date===now.date&&t<=now.minute)continue;
  const end=t+duration;
  const free=active.some(s=>professionalHoursAllow(s.weekly_hours,date,t,t+duration)&&!agenda.blocks.some(b=>(b.staff_id===null||b.staff_id===s.id)&&(
   (b.kind==='dia'&&b.date===date)||
   ((b.kind==='comida'||(b.kind==='horas'&&b.date===date))&&overlap(t,end,b.start_min,b.end_min))
  ))&&!agenda.appointments.some(a=>a.id!==ignoreId&&a.staff_id===s.id&&a.date===date&&a.status!=='cancelada'&&overlap(t,end,a.start_min,a.end_min)));
  if(free)out.push(t);
 }
 return out;
}
export function exceptionalStarts(agenda,date,staffId,duration,source='local',now=cityClock()){
 if(!validDate(date)||date<now.date||agenda.business.read_only||!Number.isInteger(duration)||duration<1||duration>480)return [];
 const active=agenda.staff.filter(s=>s.active&&UUID.test(s.id)&&(staffId==='any'||s.id===staffId));
 const h=agenda.business.hours.find(h=>h.dow===new Date(date+'T00:00:00Z').getUTCDay());
 const open=h&&!h.closed?mins(h.open):-1,close=h&&!h.closed?mins(h.close):-1;
 const candidates=source==='sincita'?(date===now.date?[now.minute]:[]):Array.from({length:96},(_,i)=>i*15).filter(t=>date!==now.date||t>now.minute);
 return candidates.filter(t=>t+duration<=1440&&!(open>=0&&close>open&&t>=open&&t+duration<=close)&&active.some(s=>professionalHoursAllow(s.weekly_hours,date,t,t+duration)&&!agenda.blocks.some(b=>(b.staff_id===null||b.staff_id===s.id)&&((b.kind==='dia'&&b.date===date)||((b.kind==='comida'||b.kind==='horas'&&b.date===date)&&overlap(t,t+duration,b.start_min,b.end_min))))&&!agenda.appointments.some(a=>a.staff_id===s.id&&a.date===date&&a.status!=='cancelada'&&overlap(t,t+duration,a.start_min,a.end_min))));
}
export function newEditor(agenda,date,source='local',requestId=globalThis.crypto.randomUUID()){
 return {kind:'book',date,source,requestId,staffId:'any',serviceId:agenda.services.find(s=>s.active)?.id||'',startMin:'',name:'',phone:'',email:''};
}
export function moveEditor(agenda,date,appointment){
 return {kind:'move',date,staffId:agenda.staff.some(s=>s.id===appointment.staff_id&&s.active)?appointment.staff_id:'',startMin:'',original:{id:appointment.id,updated_at:appointment.updated_at,duration_min:appointment.duration_min,status:appointment.status,client_name:appointment.client_name,service_name:appointment.service_name}};
}
export function editorDuration(editor,agenda){
 return editor.kind==='move'?editor.original.duration_min:agenda.services.find(s=>s.id===editor.serviceId&&s.active)?.duration_min;
}
export function validateEditor(editor,agenda,perms,now=cityClock()){
 if(!validDate(editor.date)||editor.date<now.date)throw new Error('Selecciona una fecha vigente.');
 if(editor.kind==='book'){
  if(!mayBook(perms,agenda)||!UUID.test(editor.requestId))throw new Error('No tienes permiso para crear citas.');
  if(!['local','sincita'].includes(editor.source)||editor.source==='sincita'&&editor.date!==now.date)throw new Error('Sin cita solo se registra para hoy.');
  const name=String(editor.name||'').trim(),phone=String(editor.phone||'').trim(),email=String(editor.email||'').trim().toLowerCase(),walk=editor.source==='sincita';
  if(email&&(email.length>320||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))throw new Error('Ingresa un correo electrónico válido.');
  if(phone&&!/^\d{10}$/.test(phone))throw new Error('Revisa el WhatsApp de diez dígitos.');
  if(editor.clientId){
   if(!UUID.test(editor.clientId)||!walk&&!editor.clientHasPhone&&!phone)throw new Error('Ingresa un WhatsApp de diez dígitos.');
  }else if((!walk&&!name)||name.length>80||/[\u0000-\u001f\u007f]/.test(name)||(!walk&&!phone))throw new Error('Revisa el nombre y el WhatsApp de diez dígitos.');
 }else if(editor.kind==='move'){
  if(!mayReschedule(perms,agenda,editor.original)||editor.staffId==='any')throw new Error('No tienes permiso para cambiar esta cita.');
 }else throw new Error('Acción no disponible.');
 const start=editor.startMin===''?-1:Number(editor.startMin);
 const exceptional=editor.kind==='book'&&editor.exceptional===true;
 if(!(exceptional?exceptionalStarts(agenda,editor.date,editor.staffId,editorDuration(editor,agenda),editor.source,now):availableStarts(agenda,editor.date,editor.staffId,editorDuration(editor,agenda),editor.kind==='move'?editor.original.id:null,now)).includes(start))throw new Error('Selecciona un horario disponible.');
 const common={bid:agenda.business.id,staffId:editor.staffId==='any'?null:editor.staffId,date:editor.date,startMin:start};
 return editor.kind==='book'?{...common,requestId:editor.requestId,...(editor.clientId?{clientId:editor.clientId,name:null,phone:editor.phone.trim()||null}:{name:editor.name.trim()||'Cliente sin cita',phone:editor.phone.trim()}),email:String(editor.email||'').trim().toLowerCase()||null,serviceId:editor.serviceId,source:editor.source,...(exceptional?{exceptional:true,reason:'Atención fuera del horario comercial'}:{})}:{...common,id:editor.original.id,expected:editor.original.updated_at};
}
const option=(v,label,current)=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?' selected':'')+'>'+esc(label)+'</option>';
function select(id,label,options){return '<div class="f"><label for="'+id+'">'+esc(label)+'</label><div class="inp"><select id="'+id+'">'+options+'</select></div></div>';}
export function renderEditor(editor,agenda,message='',now=cityClock()){
 const giro=getGiro(agenda.business.giro_id),move=editor.kind==='move';
 const duration=editorDuration(editor,agenda),exceptional=!move&&editor.exceptional===true,slots=exceptional?exceptionalStarts(agenda,editor.date,editor.staffId,duration,editor.source,now):availableStarts(agenda,editor.date,editor.staffId,duration,move?editor.original.id:null,now);
 const staff=agenda.staff.filter(s=>s.active&&UUID.test(s.id));
 const services=agenda.services.filter(s=>s.active&&UUID.test(s.id)&&Number.isInteger(s.duration_min));
 const title=move?'Cambiar horario':editor.source==='sincita'?giro.vocab.walkInTitle:giro.vocab.newAppointment;
 return '<div class="scroll pad-action"><div class="pad"><div class="eyebrow">Agenda</div><h1 class="h1" style="font-size:28px;margin-top:6px">'+esc(title)+'</h1>'
  +(move?'<div class="hcard"><div class="hh">'+esc(editor.original.client_name)+'</div><p class="sub">'+esc(editor.original.service_name)+' · '+duration+' min. Se conserva el servicio y la duración originales.</p></div>':'')
  +'<div class="form">'+(!move?select('team-ed-service','Servicio',option('','Selecciona',editor.serviceId)+services.map(s=>option(s.id,s.name+' · '+s.duration_min+' min',editor.serviceId)).join('')):'')
  +select('team-ed-staff',giro.vocab.staffOne,(move?option('','Selecciona',editor.staffId):option('any','Quien esté libre',editor.staffId))+staff.map(s=>option(s.id,s.name,editor.staffId)).join(''))
  +'<div class="f"><label for="team-ed-date">Fecha</label><div class="inp"><input type="date" id="team-ed-date" min="'+now.date+'" value="'+esc(editor.date)+'"'+(editor.source==='sincita'?' disabled':'')+'></div></div>'
  +(!move&&editor.allowExceptional?'<label class="note"><input type="checkbox" id="team-ed-exception" '+(exceptional?'checked':'')+'> Horario excepcional (fuera del horario comercial)</label>':'')
  +(exceptional?'<p class="note" role="status" style="background:#fcf0d7;color:#805100">Se avisará al superior correspondiente, si existe. El horario público no cambia.</p>':'')
  +select('team-ed-start','Horario',option('','Selecciona',editor.startMin)+slots.map(t=>option(t,t12(hhmm(t))+' a '+t12(hhmm(t+duration)),editor.startMin)).join(''))
  +'<p id="team-near-start" class="note"'+(nearStartText(editor.date,editor.startMin,now)?'':' hidden')+'>'+esc(nearStartText(editor.date,editor.startMin,now))+'</p>'
  +(!slots.length?'<p class="helper">No hay horarios libres para esta selección.</p>':'')
  +(!move?(editor.clientId?'<div class="hcard"><div class="hh">'+esc(editor.clientLabel)+'</div><button type="button" class="btn outline sm" data-team-client-clear>Usar otro cliente</button></div>':'<button type="button" class="btn outline" data-team-clients>Elegir cliente existente</button><div class="f"><label for="team-ed-name">Nombre del cliente'+(editor.source==='sincita'?' (opcional)':'')+'</label><div class="inp"><input id="team-ed-name" maxlength="80" autocomplete="off" value="'+esc(editor.name)+'"></div></div>')+(editor.clientId&&editor.clientHasPhone?'':'<div class="f"><label for="team-ed-phone">WhatsApp'+(editor.source==='sincita'?' (opcional)':'')+'</label><div class="inp"><span class="pre">+52</span><input id="team-ed-phone" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel" value="'+esc(editor.phone)+'"></div></div>')+'<div class="f"><label for="team-ed-email">Correo electrónico (opcional)</label><div class="inp"><input id="team-ed-email" type="email" autocomplete="email" maxlength="320" value="'+esc(editor.email||'')+'" placeholder="nombre@correo.com"></div></div><p class="helper">'+(editor.source==='sincita'?'Los datos de contacto son recomendables para futuros avisos.':'El correo es opcional; WhatsApp es necesario para contactar al cliente.')+'</p>':'')
  +'</div>'+(message?'<p class="err" role="status">'+esc(message)+'</p>':'')+'<button type="button" class="btn outline" data-team-editor-back>Volver</button></div></div>'
  +'<div class="actionbar"><button type="button" class="btn primary" data-team-editor-save'+(!slots.length?' disabled':'')+'>'+ (move?'Guardar horario':'Generar cita')+'</button></div>';
}
export function validateSavedAppointment(result,payload,kind){
 const expected=kind==='book'?payload.requestId:payload.id;
 if(!result||result.id!==expected||result.date!==payload.date||result.start_min!==payload.startMin||
    result.status!=='confirmada'||!UUID.test(result.staff_id)||payload.staffId&&result.staff_id!==payload.staffId||
    typeof result.updated_at!=='string'||!result.updated_at)throw new Error('Respuesta no confirmada.');
 return result.id;
}
export function mutationFeedback(err,kind){
 const known=new Set(['Ese horario ya no está libre.','Ya no se puede cambiar dentro del plazo vigente.','La cita cambió o no está disponible.','El servicio no está disponible.','El negocio está en modo consulta.','No tienes permiso para esta acción.','Se requiere WhatsApp para sin cita.']);
 if(known.has(err?.message))return err.message+' Se actualizó la agenda.';
 return kind==='book'?'No se confirmó la cita. Revisa esta agenda antes de volver a registrarla.':'No se confirmó el cambio. Revisa este día y el día original antes de repetir.';
}

export function clientPageProjection(raw){
 if(!Array.isArray(raw)||raw.length>50)throw Error('No se pudo consultar clientes.');
 const seen=new Set();
 return raw.map(c=>{
  if(!c||!UUID.test(c.id)||seen.has(c.id)||typeof c.name!=='string'||typeof c.whatsapp!=='string')throw Error('No se pudo consultar clientes.');
  seen.add(c.id);const hasPhone=/^\d{10}$/.test(c.whatsapp);
  return {id:c.id,name:c.name,hasPhone,last4:hasPhone?c.whatsapp.slice(-4):''};
 });
}
export function renderClientPicker(rows,message='',hasPrevious=false,query='',searchEnabled=false){
 return '<div class="scroll"><div class="pad"><h1 class="h1">Elegir cliente</h1>'
 +(searchEnabled?'<div class="booking-client-search"><div class="f"><label for="team-client-query">Nombre o WhatsApp</label><div class="inp"><input id="team-client-query" type="search" maxlength="80" autocomplete="off" placeholder="Buscar cliente" value="'+esc(query)+'"></div></div><button type="button" class="btn outline" data-team-clients-search>Buscar</button></div>':'')
 +(message?'<p class="sub">'+esc(message)+'</p>':'')
 +(rows.length?rows.map(c=>'<button class="row" type="button" data-team-client-id="'+esc(c.id)+'"><span class="t"><span class="n">'+esc(c.name)+'</span><span class="d">'+(c.last4?'WhatsApp · '+esc(c.last4):'Sin número')+'</span></span></button>').join(''):'<div class="empty">No encontramos clientes con esa búsqueda.</div>')
 +(hasPrevious?'<button class="btn outline" data-team-clients-prev>Página anterior</button>':'')
 +(rows.length===50?'<button class="btn outline" data-team-clients-next>Siguiente página</button>':'')
 +'<button class="btn outline" data-team-clients-back>Volver</button></div></div>';
}

