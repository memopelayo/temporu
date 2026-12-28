import {esc} from '../util.js?v=4eeeb7f0e3';
import {getGiro} from '../giros/index.js?v=3251423e05';
import {chooseMembership,effectivePermissions} from './access.js?v=561b849608';
import {cityClock} from './agenda-editor.js?v=4f057cc94f';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAYS=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'],ORDER=[1,2,3,4,5,6,0];
const KINDS={horas:'Unas horas',comida:'Comida diaria',dia:'Día libre'};
export const mayViewAvailability=p=>p.has('availability.manage');
const mayWrite=(p,ro)=>ro!==true&&mayViewAvailability(p);
const validTimeStamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
export function validDate(x){
 if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
 const d=new Date(x+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===x;
}
export function datePlus(x,n){
 if(!validDate(x)||!Number.isInteger(n))throw Error('Revisa la fecha.');
 const d=new Date(x+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);
 return d.toISOString().slice(0,10);
}
export function timeMinute(x){
 if(typeof x!=='string'||!/^\d{1,2}:\d{2}$/.test(x))return -1;
 const [h,m]=x.split(':').map(Number);return (h<=23&&m<=59||h===24&&m===0)?h*60+m:-1;
}
const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const range=(a,b)=>Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<1440&&b>a&&b<=1440;
export function cleanHours(hours){
 if(!Array.isArray(hours)||hours.length!==7)throw Error('Configura los siete días.');
 const seen=new Set();
 return hours.map(d=>{
  if(!d||!Number.isInteger(d.dow)||d.dow<0||d.dow>6||seen.has(d.dow)||typeof d.closed!=='boolean')throw Error('Revisa los días.');
  seen.add(d.dow);
  if(d.closed)return {dow:d.dow,closed:true,open:'09:00',close:'18:00'};
  const a=timeMinute(d.open),b=timeMinute(d.close);
  if(!range(a,b))throw Error('Revisa apertura y cierre de '+DAYS[d.dow]+'.');
  return {dow:d.dow,closed:false,open:time(a),close:time(b)};
 }).sort((a,b)=>a.dow-b.dow);
}
export function projectAvailability(raw){
 if(!raw||!validTimeStamp(raw.updated_at)||!Array.isArray(raw.staff)||!Array.isArray(raw.blocks))throw Error('No se pudo verificar la disponibilidad.');
 const staff=raw.staff.map(s=>{
  if(!s||!UUID.test(s.id)||typeof s.name!=='string'||typeof s.active!=='boolean')throw Error('Profesional no válido.');
  return {id:s.id,name:s.name,active:s.active};
 });
 if(new Set(staff.map(s=>s.id)).size!==staff.length)throw Error('Profesionales duplicados.');
 const blocks=raw.blocks.map(b=>{
  if(!b||!UUID.test(b.id)||!UUID.test(b.team_version)||b.staff_id!==null&&!staff.some(s=>s.id===b.staff_id)||!Object.hasOwn(KINDS,b.kind))throw Error('Bloqueo no válido.');
  if(b.kind!=='comida'&&!validDate(b.date)||b.kind!=='dia'&&!range(b.start_min,b.end_min))throw Error('Horario de bloqueo no válido.');
  return {id:b.id,version:b.team_version,staffId:b.staff_id,kind:b.kind,date:b.kind==='comida'?null:b.date,start:b.kind==='dia'?null:b.start_min,end:b.kind==='dia'?null:b.end_min};
 });
 if(new Set(blocks.map(b=>b.id)).size!==blocks.length)throw Error('Bloqueos duplicados.');
 return {hours:cleanHours(raw.hours),version:raw.updated_at,staff,blocks};
}
export function validateHours(hours,bid,version){
 if(!UUID.test(bid)||!validTimeStamp(version))throw Error('Horario no válido.');
 return {bid,expected:version,hours:cleanHours(hours)};
}
export function validateBlock(d,bid,staff,today=cityClock().date){
 if(!UUID.test(bid)||!UUID.test(d.id)||!Object.hasOwn(KINDS,d.kind)||!validDate(today))throw Error('Bloqueo no válido.');
 const staffId=d.staffId==='all'?null:d.staffId;
 if(staffId!==null&&!staff.some(s=>s.id===staffId&&s.active))throw Error('Selecciona un profesional activo.');
 const date=d.kind==='comida'?null:d.date;
 if(date!==null&&(!validDate(date)||date<today||date>'9999-11-30'))throw Error('Selecciona una fecha vigente.');
 const start=d.kind==='dia'?null:timeMinute(d.from),end=d.kind==='dia'?null:timeMinute(d.to);
 if(d.kind!=='dia'&&!range(start,end))throw Error('La hora final debe ser posterior a la inicial.');
 return {bid,id:d.id,staffId,kind:d.kind,date,start,end};
}
const wrap=html=>'<div class="scroll"><div class="pad team-pad">'+html+'</div></div>';
const btn=(label,attrs,kind='outline')=>'<button type="button" class="btn '+kind+'" '+attrs+'>'+esc(label)+'</button>';
const option=(v,label,current)=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(label)+'</option>';
const select=(id,label,options)=>'<div class="f"><label for="'+id+'">'+esc(label)+'</label><div class="inp"><select id="'+id+'">'+options+'</select></div></div>';
const dateInput=(id,label,value,min)=>'<div class="f"><label for="'+id+'">'+esc(label)+'</label><div class="inp"><input type="date" id="'+id+'" value="'+esc(value)+'" min="'+esc(min)+'"></div></div>';
function times(value,allowEnd){
 const picked=timeMinute(value),a=[];
 for(let m=0;m<1440;m+=15)a.push(m);
 if(allowEnd)a.push(1440);
 if(picked>=0&&(picked<1440||allowEnd)&&!a.includes(picked))a.push(picked);
 return a.sort((x,y)=>x-y).map(m=>option(time(m),time(m),time(picked))).join('');
}
const head='<div class="eyebrow">Agenda</div><h1 class="h1">Horarios y bloqueos</h1>';
const blockLabel=b=>KINDS[b.kind]+(b.date?' · '+b.date:' · Todos los días')+(b.kind!=='dia'?' · '+time(b.start)+' a '+time(b.end):'');
const who=(id,staff)=>id===null?'Todo el equipo':staff.find(s=>s.id===id)?.name||'Profesional';
export function renderAvailability({record,perms=new Set(),readOnly=null,mode=null,draft=null,note='',from,to,today=cityClock().date,giroId=null}){
 const msg=note?'<p class="sub" role="status">'+esc(note)+'</p>':'',write=mayWrite(perms,readOnly);
 if(!record)return wrap(head+msg);
 if(mode==='hours'&&write&&draft){
  return wrap(head+msg+'<div class="sec"><h3>Horario semanal del negocio</h3></div><p class="sub">Configura los siete días. 24:00 significa medianoche al terminar el día.</p>'+ORDER.map(d=>{
   const h=draft.find(x=>x.dow===d);
   return '<div class="hcard"><div class="hh">'+DAYS[d]+'</div><label><input type="checkbox" id="ta-closed-'+d+'" '+(h.closed?'checked':'')+'> Cerrado</label><div class="f2">'+select('ta-open-'+d,'Abre',times(h.open,false))+select('ta-close-'+d,'Cierra',times(h.close,true))+'</div></div>';
  }).join('')+'<p class="helper">Si marcas cerrado, las horas de ese día se ignoran. No se guardará si afecta citas confirmadas.</p>'+btn('Guardar horario','data-ta-hours-save','primary')+btn('Cancelar','data-ta-list'));
 }
 if(mode==='block'&&write&&draft){
  const staffOne=giroId?getGiro(giroId).vocab.staffOne:'Profesional';
  return wrap(head+msg+'<div class="hcard"><div class="hh">Nuevo bloqueo</div>'+select('ta-staff',staffOne,option('all','Todo el equipo',draft.staffId)+record.staff.filter(s=>s.active).map(s=>option(s.id,s.name,draft.staffId)).join(''))+select('ta-kind','Tipo',Object.entries(KINDS).map(([k,v])=>option(k,v,draft.kind)).join(''))+(draft.kind==='comida'?'':dateInput('ta-date','Fecha',draft.date,today))+(draft.kind==='dia'?'':'<div class="f2">'+select('ta-from','Desde',times(draft.from,false))+select('ta-to','Hasta',times(draft.to,true))+'</div>')+'<p class="helper">'+(draft.kind==='comida'?'Se repite todos los días hasta que lo retires.':draft.kind==='dia'?'Para vacaciones de varios días, registra cada fecha por separado.':'Solo se bloquea la fecha elegida.')+' Si coincide con citas confirmadas, el servidor rechazará el bloqueo.</p>'+btn('Guardar bloqueo','data-ta-block-save','primary')+btn('Cancelar','data-ta-list')+'</div>');
 }
 if(mode==='remove'&&write&&draft)return wrap(head+msg+'<div class="hcard"><div class="hh">Retirar bloqueo</div><p class="sub">'+esc(who(draft.staffId,record.staff)+' · '+blockLabel(draft))+'</p><p class="helper">El horario podría volver a estar disponible para nuevas citas.</p>'+btn('Confirmar','data-ta-remove-save','primary')+btn('Cancelar','data-ta-list')+'</div>');
 const hours=ORDER.map(d=>{const h=record.hours.find(x=>x.dow===d);return '<div class="row"><span class="t"><span class="n">'+DAYS[d]+'</span><span class="d">'+(h.closed?'Cerrado':esc(h.open+' a '+h.close))+'</span></span></div>';}).join('');
 const blocks=[...record.blocks].sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.start||0)-(b.start||0));
 return wrap(head+msg+(readOnly===true?'<p class="note">Modo consulta: no se permiten cambios.</p>':readOnly===null?'<p class="helper">El plan se verifica al guardar.</p>':'')+'<div class="sec"><h3>Horario semanal del negocio</h3></div><div class="list">'+hours+'</div>'+(write?btn('Editar horario','data-ta-hours'):'')+'<div class="sec"><h3>Bloqueos y descansos</h3></div><p class="sub">Comidas recurrentes y bloqueos del '+esc(from)+' al '+esc(to)+'.</p>'+dateInput('ta-range','Consultar desde',from,today)+btn('Consultar','data-ta-range')+btn('Próximos 31 días','data-ta-next')+(write?btn('Nuevo bloqueo','data-ta-new','primary'):'')+(blocks.length?'<div class="list">'+blocks.map(b=>'<div class="row"><span class="t"><span class="n">'+esc(who(b.staffId,record.staff))+'</span><span class="d">'+esc(blockLabel(b))+'</span></span>'+(write?btn('Retirar','data-ta-remove="'+b.id+'"','outline sm'):'')+'</div>').join('')+'</div>':'<div class="empty">Sin bloqueos en este intervalo.</div>')+btn('Actualizar','data-ta-refresh')+btn('Volver','data-ta-back','ghost'));
}
export function mountAvailabilityManager({root,data,member,userId,readOnly=null,giroId=null,onBack,now=()=>cityClock().date,newId=()=>globalThis.crypto.randomUUID()}){
 const controller=new AbortController(),signal=controller.signal;
 let record=null,perms=new Set(),mode=null,draft=null,note='',busy=false,closed=false,from=now(),to=datePlus(from,30);
 const clear=()=>{record=null;perms=new Set();mode=null;draft=null;};
 const show=()=>{if(!closed)root.innerHTML=renderAvailability({record,perms,mode,draft,note,readOnly,giroId,from,to,today:now()});};
 const leave=()=>{closed=true;clear();controller.abort();onBack();};
 async function authorize(){
  if(chooseMembership(await data.team.businesses(),member.id).kind!=='admin')throw Error('access');
  const p=effectivePermissions(await data.team.permissions(member.id,userId));
  if(!mayViewAvailability(p))throw Error('access');return p;
 }
 async function load(message='',start=from){
  busy=true;clear();from=start<now()?now():start;to=datePlus(from,30);root.innerHTML=wrap('<h1 class="h1">Consultando disponibilidad…</h1>');
  try{
   const p=await authorize(),r=projectAvailability(await data.team.availability({bid:member.id,from,to}));
   if(r.blocks.some(b=>b.date!==null&&(b.date<from||b.date>to)))throw Error('interval');
   if(closed)return;
   record=r;perms=p;note=message;show();
  }catch{clear();if(!closed)root.innerHTML=wrap('<h1 class="h1">No se pudo consultar la disponibilidad o tu acceso cambió.</h1>'+btn('Volver','data-ta-back','ghost'));}
  finally{busy=false;}
 }
 async function write(action,payload){
  busy=true;clear();root.innerHTML=wrap('<h1 class="h1">Guardando…</h1>');let message,start=from;
  if(action==='add'&&payload.date&&(payload.date<from||payload.date>to))start=payload.date;
  try{
   if(!mayWrite(await authorize(),readOnly))throw Error('No tienes permiso para esta acción.');
   if(action==='hours'){
    const r=await data.team.setHours(payload);
    if(!r||!validTimeStamp(r.updated_at)||JSON.stringify(cleanHours(r.hours))!==JSON.stringify(payload.hours))throw Error('response');
    message='Horario guardado.';
   }else if(action==='add'){
    const r=await data.team.addBlock(payload);
    if(!r||r.id!==payload.id||!UUID.test(r.team_version))throw Error('response');
    message='Bloqueo guardado.';
   }else{
    if(await data.team.removeBlock(payload)!==null)throw Error('response');
    message='Bloqueo retirado.';
   }
  }catch(err){
   const safe=['El negocio está en modo consulta.','No tienes permiso para esta acción.','El profesional no está disponible.','Hay citas confirmadas en ese horario. Reagenda primero.','El horario afectaría citas confirmadas. Reagenda primero.','El horario cambió. Recarga.','El bloqueo cambió o no está disponible.','El bloqueo ya existe o no está disponible. Recarga.'];
   if(err?.message===safe[0])readOnly=true;
   message=safe.includes(err?.message)?err.message:'No se confirmó el cambio. Revisa la disponibilidad antes de repetir.';
  }finally{if(!closed)await load(message,start);else busy=false;}
 }
 function readDraft(){
  const el=id=>root.querySelector(id);
  draft={...draft,staffId:el('#ta-staff').value,kind:el('#ta-kind').value,date:el('#ta-date')?.value??draft.date,from:el('#ta-from')?.value??draft.from,to:el('#ta-to')?.value??draft.to};
 }
 root.addEventListener('change',e=>{
  if(closed||busy||mode!=='block'||e.target.id!=='ta-kind')return;
  readDraft();note='';show();
 },{signal});
 root.addEventListener('click',async e=>{
  if(closed||busy)return;const t=e.target.closest('button');if(!t||t.disabled)return;
  if(t.hasAttribute('data-ta-back')){leave();return;}
  if(t.hasAttribute('data-ta-list')||t.hasAttribute('data-ta-refresh')){await load();return;}
  if(!record)return;
  if(t.hasAttribute('data-ta-range')){
   const start=root.querySelector('#ta-range').value;
   if(!validDate(start)||start<now()||start>'9999-11-30'){note='Selecciona una fecha vigente.';show();return;}
   await load('',start);return;
  }
  if(t.hasAttribute('data-ta-next')){if(to>='9999-11-30'){note='Fin del intervalo disponible.';show();return;}await load('',datePlus(to,1));return;}
  if(!mayWrite(perms,readOnly))return;
  if(t.hasAttribute('data-ta-hours')){mode='hours';draft=record.hours.map(h=>({...h}));note='';show();return;}
  if(t.hasAttribute('data-ta-new')){mode='block';draft={id:newId(),staffId:'all',kind:'horas',date:from,from:'14:00',to:'15:00'};note='';show();return;}
  const b=record.blocks.find(b=>b.id===t.dataset.taRemove);
  if(b){mode='remove';draft=b;note='';show();return;}
  if(t.hasAttribute('data-ta-hours-save')&&mode==='hours'){
   draft=ORDER.map(d=>({dow:d,closed:root.querySelector('#ta-closed-'+d).checked,open:root.querySelector('#ta-open-'+d).value,close:root.querySelector('#ta-close-'+d).value}));
   let p;try{p=validateHours(draft,member.id,record.version);}catch(err){note=err.message;show();return;}
   await write('hours',p);return;
  }
  if(t.hasAttribute('data-ta-block-save')&&mode==='block'){
   readDraft();let p;try{p=validateBlock(draft,member.id,record.staff,now());}catch(err){note=err.message;show();return;}
   await write('add',p);return;
  }
  if(t.hasAttribute('data-ta-remove-save')&&mode==='remove'){
   await write('remove',{bid:member.id,id:draft.id,expected:draft.version});
  }
 },{signal});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy&&!closed)load();},{signal});
 load();
}
