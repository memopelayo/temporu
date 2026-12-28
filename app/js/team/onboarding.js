import { getPlan, PLANS } from '../plans.js?v=1509bb6e36';
import { esc } from '../util.js?v=4eeeb7f0e3';
import { ic } from '../icons.js?v=9435651878';
import { specialtiesForGiro } from '../specialties.js?v=850e091929';
import { DEFAULT_INVITE_PERMISSIONS, permissionPickerHtml } from '../admin-permissions.js?v=a4732b06b2';

export const onboardingDefaults=()=>({management:'self',ownerAttends:false,ownerName:'',ownerRole:'',adminName:'',adminEmail:'',adminPermissions:DEFAULT_INVITE_PERMISSIONS.slice()});
export function planFits(planId,count,management) {
  return PLANS.some(p=>p.id===planId) && count>=1 && count<=getPlan(planId).maxStaff && count<=30 && !(management==='help'&&planId==='solo');
}
export function buildTeam(draft,staff,ownerEmail='') {
  if(!['self','help'].includes(draft.management)) throw Error('Elige quién administrará el negocio.');
  const roleOf=s=>String(s||'').trim();
  const withRole=(person,role)=>roleOf(role)?{...person,role:roleOf(role)}:person;
  const others=staff.map(s=>withRole({name:String(s.name||'').trim()},s.role)).filter(s=>s.name);
  const ownerName=String(draft.ownerName||'').trim();
  if(draft.ownerAttends&&!ownerName)throw Error('Escribe el nombre visible del dueño.');
  const people=[...(draft.ownerAttends?[withRole({name:ownerName,ownerProfile:true},draft.ownerRole)]:[]),...others];
  if(!people.length)throw Error('Anota al menos a una persona que atienda.');
  if(people.length>30)throw Error('El alta admite hasta 30 profesionales. Agrega más después si tu plan lo permite.');
  if(people.some(p=>p.name.length>40||(p.role||'').length>40))throw Error('Revisa los nombres de los profesionales.');
  let adminDraft=null;
  if(draft.management==='help'){
    const name=String(draft.adminName||'').trim(),email=String(draft.adminEmail||'').trim().toLowerCase();
    if(!name||name.length>120||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split('@').length!==2)throw Error('Revisa el nombre y correo de la persona administradora.');
    if(email===String(ownerEmail||'').trim().toLowerCase())throw Error('El dueño ya tiene acceso. Usa su propia cuenta.');
    adminDraft={name,email,permissions:Array.isArray(draft.adminPermissions)?draft.adminPermissions:DEFAULT_INVITE_PERMISSIONS.slice()};
  }
  return {people,adminDraft};
}
export function specialtyPicker(value='',preferred='',giroId='barberia'){
  const options=[...new Set(specialtiesForGiro(giroId,preferred).filter(Boolean))];
  const custom=!!value&&!options.includes(value);
  return '<div data-specialty class="f" style="margin-top:6px"><label>Especialidad (opcional)</label><div class="inp"><select aria-label="Especialidad" data-specialty-select><option value="">Sin especialidad</option>'+options.map(x=>'<option value="'+esc(x)+'"'+(x===value?' selected':'')+'>'+esc(x)+'</option>').join('')+'<option value="__other"'+(custom?' selected':'')+'>Otro</option></select></div><div class="inp" data-specialty-custom '+(custom?'':'hidden')+'><input data-specialty-other aria-label="Otra especialidad" maxlength="40" value="'+esc(custom?value:'')+'" placeholder="Escribe la especialidad"></div></div>';
}
export function readSpecialty(root){
  const choose=root?.querySelector('[data-specialty-select]');
  return choose?.value==='__other'?(root.querySelector('[data-specialty-other]')?.value||'').trim():choose?.value||'';
}
export function renderTeamFields(draft,role,withAccount,solo=false,giroId='barberia') {
  const choice=(value,title,description)=>'<button type="button" class="choice'+(draft.management===value?' on':'')+'" data-management="'+value+'" aria-pressed="'+(draft.management===value)+'"><span class="t"><b>'+title+'</b><small>'+description+'</small></span><span class="radio">'+(draft.management===value?ic('check',13,'#fff'):'')+'</span></button>';
  return (withAccount&&!solo?'<div class="sec"><h3>¿Quién administrará tu negocio?</h3></div><div class="plan-list">'+choice('self','Yo mismo','El dueño administra con su propia cuenta.')+choice('help','Otra persona me ayuda','El dueño conserva el control y puede invitar a alguien.')+'</div>'
    +(draft.management==='help'?'<div class="hcard admin-block"><div class="hh">Administrador</div><div class="form"><div class="f"><label for="team-admin-name">Nombre del administrador</label><div class="inp"><input id="team-admin-name" maxlength="120" autocomplete="off" value="'+esc(draft.adminName)+'"></div></div><div class="f"><label for="team-admin-email">Correo electrónico</label><div class="inp"><input id="team-admin-email" type="email" maxlength="254" autocomplete="off" value="'+esc(draft.adminEmail)+'"></div></div></div><p class="helper">Al terminar el alta se envía la invitación a este correo. El administrador no ocupa un lugar de quien atiende.</p><div class="sec"><h3>Permisos iniciales</h3></div>'+permissionPickerHtml(draft.adminPermissions,'alta')+'</div>':''):'')
    +(solo?'':'<div class="sec people-head"><h3>Personas que atienden</h3><p class="helper">Estas personas salen en la agenda. El administrador no entra aquí, salvo que también atienda.</p></div>')
    +'<div class="hcard" id="owner-specialty">'+(solo?'':'<label style="display:flex;align-items:center;gap:10px"><input type="checkbox" id="team-owner-attends" '+(draft.ownerAttends?'checked':'')+'> <b>Yo también atiendo clientes</b></label>')
    +(draft.ownerAttends||solo?'<div class="f"><label for="team-owner-name">Nombre visible del dueño</label><div class="inp"><input id="team-owner-name" maxlength="40" value="'+esc(draft.ownerName)+'" autocomplete="off"></div></div>'+specialtyPicker(draft.ownerRole,role,giroId):'')+'</div>';
}
