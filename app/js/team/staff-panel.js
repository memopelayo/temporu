import {staffHoursEditor,changeStaffHoursEditor,readStaffHours,saveWeeklyHours} from '../staff-hours.js?v=20261231ausencias';
import {openAbsenceManager,dispatchPendingAbsenceMail} from '../absence-management.js?v=20261231ausencias';
import {esc} from '../util.js?v=4eeeb7f0e3';
import {roleAvatar} from './role-avatar.js?v=c73b3ba3dc';
import {getGiro} from '../giros/index.js?v=3251423e05';
import {chooseMembership,effectivePermissions} from './access.js?v=20261231ausencias';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hex=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
export const mayViewStaff=p=>p.has('professionals.manage')||p.has('professionals.disable');
export const mayEditStaff=(p,ro)=>ro!==true&&p.has('professionals.manage');
export const maySetStaffActive=(p,ro,staff,active,count)=>ro!==true&&typeof active==='boolean'&&staff.active!==active&&
 (active?p.has('professionals.manage'):p.has('professionals.disable')&&count>1);
export function projectStaff(raw){
 if(!raw||!UUID.test(raw.id)||!UUID.test(raw.team_version)||typeof raw.name!=='string'||typeof raw.role!=='string'||typeof raw.active!=='boolean'||(raw.color!==null&&typeof raw.color!=='string'))throw Error('Datos del profesional no válidos.');
 return {id:raw.id,version:raw.team_version,name:raw.name,role:raw.role,color:hex(raw.color)?raw.color:null,active:raw.active,...(Object.hasOwn(raw,'weekly_hours')?{weeklyHours:raw.weekly_hours,businessHours:raw.business_hours}: {})};
}
export function validateStaff(d,bid){
 if(!UUID.test(bid)||d.id&&(!UUID.test(d.id)||!UUID.test(d.version)))throw Error('Profesional no válido.');
 const name=d.name.trim(),role=d.role.trim(),color=d.color||null;
 if(!name||name.length>80||/[\u0000-\u001f\u007f]/.test(name)||role.length>80||/[\u0000-\u001f\u007f]/.test(role)||color!==null&&!hex(color))throw Error('Revisa nombre, función y color.');
 return {bid,id:d.id||null,expected:d.version||null,name,role,color};
}
const wrap=html=>'<div class="scroll"><div class="pad team-pad">'+html+'</div></div>';
const btn=(label,attrs,kind='outline')=>'<button type="button" class="btn '+kind+'" '+attrs+'>'+esc(label)+'</button>';
const field=(id,label,value,max)=>'<div class="f"><label for="'+id+'">'+esc(label)+'</label><div class="inp"><input id="'+id+'" value="'+esc(value??'')+'" maxlength="'+max+'" autocomplete="off"></div></div>';
const vocab=giroId=>giroId?getGiro(giroId).vocab:{staffOne:'Profesional',staffMany:'Profesionales'};
export function renderStaff({rows=[],draft=null,confirm=null,perms=new Set(),readOnly=null,giroId=null,note='',schedule=null,allowSchedule=false}){
 const words=vocab(giroId),head='<div class="eyebrow">El equipo</div><h1 class="h1">'+esc(words.staffMany)+'</h1>';
 const msg=note?'<p class="sub" role="status">'+esc(note)+'</p>':'',count=rows.filter(x=>x.active).length;
 if(schedule&&allowSchedule)return wrap(head+msg+'<h2>'+esc(schedule.name)+'</h2><p class="sub">Horario y descansos</p>'+staffHoursEditor(schedule.weeklyHours,schedule.businessHours)+btn('Guardar horario','data-ts-save-hours','primary')+btn('Volver','data-ts-list')+(schedule.active?btn('Registrar vacaciones o ausencia','data-ts-vacation'):''));
 if(draft&&mayEditStaff(perms,readOnly))return wrap(head+msg+'<div class="form">'+field('ts-name','Nombre visible',draft.name,80)+field('ts-role','Función',draft.role,80)+(draft.id?'<div class="f"><label for="ts-color">Color en la agenda (opcional)</label><div class="inp"><input id="ts-color" type="color" value="'+esc(draft.color||'#1B4332')+'"><label><input id="ts-use-color" type="checkbox" '+(draft.color?'checked':'')+'> Usar color</label></div></div>':'')+'</div><p class="helper">Es un perfil de agenda, no una cuenta de acceso.</p>'+btn('Guardar','data-ts-save','primary')+btn('Cancelar','data-ts-list')+(draft.id&&allowSchedule?btn('Horario y descansos','data-ts-hours="'+draft.id+'"'):'') );
 if(confirm)return wrap(head+msg+'<div class="hcard"><div class="hh">'+esc(confirm.active?'Activar profesional':'Desactivar profesional')+'</div><p class="sub">'+esc(confirm.row.name)+'</p><p class="helper">'+(confirm.active?'Volverá a aparecer para nuevas reservaciones si el plan lo permite.':'Dejará de recibir nuevas citas. Primero deben reasignarse sus citas confirmadas de hoy o futuras. Sus citas anteriores se conservan.')+'</p>'+btn('Confirmar','data-ts-confirm','primary')+btn('Volver','data-ts-list')+'</div>');
 return wrap(head+msg+'<p class="sub">'+count+' '+(count===1?'perfil activo':'perfiles activos')+'. No necesitan cuenta de acceso.</p>'+
 (readOnly===true?'<p class="note">Modo consulta: no se permiten cambios.</p>':readOnly===null?'<p class="helper">El plan se verifica al guardar.</p>':'')+
 (mayEditStaff(perms,readOnly)?btn('Agregar '+words.staffOne.toLowerCase(),'data-ts-new','primary'):'')+
 (rows.length?'<div class="list">'+rows.map(r=>'<div class="row">'+roleAvatar('professional',giroId,40)+'<span class="t"><span class="n">'+esc(r.name)+'</span><span class="d">'+(hex(r.color)?'<i class="dot" style="background:'+r.color+'" aria-hidden="true"></i> ':'')+esc(r.role||words.staffOne)+' · '+(r.active?'Activo':'Inactivo')+'</span></span>'+(mayEditStaff(perms,readOnly)?btn('Editar','data-ts-edit="'+r.id+'"','outline sm'):'')+(maySetStaffActive(perms,readOnly,r,!r.active,count)?btn(r.active?'Desactivar':'Activar','data-ts-toggle="'+r.id+'"','outline sm'):'')+'</div>').join('')+'</div>':'<div class="empty">Todavía no hay profesionales.</div>')+
 btn('Actualizar','data-ts-refresh')+btn('Volver','data-ts-back','ghost'));
}
export function mountStaffManager({root,data,member,userId,readOnly=null,giroId=null,onBack}){
 const controller=new AbortController(),signal=controller.signal;
 let rows=[],perms=new Set(),draft=null,confirm=null,note='',busy=false,closed=false,schedule=null;
 const allowSchedule=()=>Boolean(data.staffWeeklyHoursSave&&readOnly!==true&&perms.has('professionals.manage')&&perms.has('availability.manage')&&perms.has('agenda.manage'));
 const show=()=>{if(!closed)root.innerHTML=renderStaff({rows,perms,draft,confirm,readOnly,giroId,note,schedule,allowSchedule:allowSchedule()});};
 const leave=()=>{closed=true;rows=[];draft=null;confirm=null;perms=new Set();controller.abort();onBack();};
 async function authorize(){
  const access=chooseMembership(await data.team.businesses(),member.id);
  if(access.kind!=='admin')throw Error('access');
  const p=effectivePermissions(await data.team.permissions(member.id,userId));
  if(!mayViewStaff(p))throw Error('access');return p;
 }
 async function load(message=''){
  busy=true;rows=[];draft=null;schedule=null;confirm=null;perms=new Set();root.innerHTML=wrap('<h1 class="h1">Consultando equipo…</h1>');
  try{
   const p=await authorize(),raw=await data.team.staff(member.id);
   if(!Array.isArray(raw))throw Error('data');
   if(closed)return;
   const projected=raw.map(projectStaff);if(new Set(projected.map(r=>r.id)).size!==projected.length)throw Error('data');
   rows=projected;perms=p;note=message;show();
  }catch{rows=[];draft=null;confirm=null;perms=new Set();if(!closed)root.innerHTML=wrap('<h1 class="h1">No se pudo consultar el equipo o tu acceso cambió.</h1>'+btn('Volver','data-ts-back','ghost'));}
  finally{busy=false;}
 }
 async function write(action,payload){
  busy=true;rows=[];draft=null;confirm=null;perms=new Set();root.innerHTML=wrap('<h1 class="h1">Guardando…</h1>');
  let message;
  try{
   const p=await authorize();
   if(action==='save'&&!p.has('professionals.manage')||action==='toggle'&&!p.has(payload.active?'professionals.manage':'professionals.disable'))throw Error('No tienes permiso para esta acción.');
   if(action==='save'){
    const r=projectStaff(await data.team.saveStaff(payload));
    if(payload.id&&r.id!==payload.id||r.name!==payload.name||r.role!==payload.role||(r.color||'').toLowerCase()!==(payload.color||'').toLowerCase())throw Error('response');
   }else{
    const r=await data.team.staffActive(payload);
    if(!r||r.id!==payload.id||r.active!==payload.active||!UUID.test(r.team_version))throw Error('response');
   }
   message=action==='save'?'Profesional guardado.':payload.active?'Profesional activado.':'Profesional desactivado.';
  }catch(err){
   const safe=['El negocio está en modo consulta.','El profesional cambió o no está disponible.','No tienes permiso para esta acción.','Conserva al menos un profesional activo y reasigna primero sus citas de hoy o futuras.'];
   if(err?.message==='El negocio está en modo consulta.')readOnly=true;
   message=safe.includes(err?.message)?err.message:'No se confirmó el cambio. Revisa el equipo antes de repetir; comprueba también el límite de tu plan.';
  }finally{if(!closed)await load(message);else busy=false;}
 }
 root.addEventListener('click',async e=>{
  if(closed||busy)return;const t=e.target.closest('button');if(!t||t.disabled)return;
  if(t.hasAttribute('data-ts-back')){leave();return;}
  if(t.hasAttribute('data-ts-refresh')||t.hasAttribute('data-ts-list')){await load();return;}
  if(t.hasAttribute('data-ts-new')&&mayEditStaff(perms,readOnly)){draft={name:'',role:vocab(giroId).staffOne,color:null};note='';show();return;}
  const sh=rows.find(r=>r.id===t.dataset.tsHours);
  if(sh&&allowSchedule()){schedule=sh;draft=null;note='';show();return;}
  if(t.hasAttribute('data-ts-save-hours')&&schedule&&allowSchedule()){
   let hours;try{hours=readStaffHours(root);}catch(err){note=err.message;show();return;}
   busy=true;try{const r=await saveWeeklyHours(data,member.id,schedule.id,schedule.version,hours);if(!r)return;
    const list=r.cases?.length?await data.absenceList(member.id):[];
    const items=list.filter(c=>r.cases.includes(c.id)).flatMap(c=>c.items||[]);
    if(items.length)void dispatchPendingAbsenceMail(items,member.id,x=>data.sendAppointmentUpdate(x));
    await load('Horario guardado.');
    if(r.cases?.length)openAbsenceManager({data,bid:member.id,multiBranch:member.plan==='pro',staff:rows,initialCase:r.cases.length===1?r.cases[0]:null,onClose:()=>{void load();}});
   }catch(err){note=err.message||'No se confirmó el horario.';show();}finally{busy=false;}return;
  }
  if(t.hasAttribute('data-ts-vacation')&&schedule?.active&&allowSchedule()){
   openAbsenceManager({data,bid:member.id,multiBranch:member.plan==='pro',staff:[schedule],initialVacationStaff:schedule.id,onClose:()=>{void load();}});return;
  }
  const edit=rows.find(r=>r.id===t.dataset.tsEdit),toggle=rows.find(r=>r.id===t.dataset.tsToggle);
  if(edit&&mayEditStaff(perms,readOnly)){draft={...edit};note='';show();return;}
  if(toggle&&maySetStaffActive(perms,readOnly,toggle,!toggle.active,rows.filter(r=>r.active).length)){confirm={row:toggle,active:!toggle.active};note='';show();return;}
  if(t.hasAttribute('data-ts-confirm')&&confirm){
   const {row,active}=confirm;if(maySetStaffActive(perms,readOnly,row,active,rows.filter(r=>r.active).length))await write('toggle',{bid:member.id,id:row.id,expected:row.version,active});return;
  }
  if(t.hasAttribute('data-ts-save')&&draft&&mayEditStaff(perms,readOnly)){
   draft={...draft,name:root.querySelector('#ts-name').value,role:root.querySelector('#ts-role').value,color:root.querySelector('#ts-use-color')?.checked?root.querySelector('#ts-color').value:null};
   let payload;try{payload=validateStaff(draft,member.id);}catch(err){note=err.message;show();return;}
   await write('save',payload);
  }
 },{signal});
 root.addEventListener('change',e=>{if(schedule)changeStaffHoursEditor(root,e.target);},{signal});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy&&!closed&&!schedule)load();},{signal});
 load();
}

