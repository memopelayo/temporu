import { getPlan, PLANS } from '../plans.js';
import { esc } from '../util.js';
import { ic } from '../icons.js';

export const onboardingDefaults=()=>({management:'self',ownerAttends:false,ownerName:'',adminName:'',adminEmail:''});
export function planFits(planId,count,management) {
  return PLANS.some(p=>p.id===planId) && count>=1 && count<=getPlan(planId).maxStaff && count<=30 && !(management==='help'&&planId==='solo');
}
export function buildTeam(draft,staff,ownerEmail='') {
  if(!['self','help'].includes(draft.management)) throw Error('Elige quién administrará el negocio.');
  const others=staff.map(s=>({name:String(s.name||'').trim()})).filter(s=>s.name);
  const ownerName=String(draft.ownerName||'').trim();
  if(draft.ownerAttends&&!ownerName)throw Error('Escribe el nombre visible del dueño.');
  const people=[...(draft.ownerAttends?[{name:ownerName,ownerProfile:true}]:[]),...others];
  if(!people.length)throw Error('Anota al menos a una persona que atienda.');
  if(people.length>30)throw Error('El alta admite hasta 30 profesionales. Agrega más después si tu plan lo permite.');
  if(people.some(p=>p.name.length>40))throw Error('Revisa los nombres de los profesionales.');
  let adminDraft=null;
  if(draft.management==='help'){
    const name=String(draft.adminName||'').trim(),email=String(draft.adminEmail||'').trim().toLowerCase();
    if(!name||name.length>120||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.split('@').length!==2)throw Error('Revisa el nombre y correo de la persona administradora.');
    if(email===String(ownerEmail||'').trim().toLowerCase())throw Error('El dueño ya tiene acceso. Usa su propia cuenta.');
    adminDraft={name,email};
  }
  return {people,adminDraft};
}
export function renderTeamFields(draft,role,withAccount) {
  const choice=(value,title,description)=>'<button type="button" class="choice'+(draft.management===value?' on':'')+'" data-management="'+value+'" aria-pressed="'+(draft.management===value)+'"><span class="t"><b>'+title+'</b><small>'+description+'</small></span><span class="radio">'+(draft.management===value?ic('check',13,'#fff'):'')+'</span></button>';
  return (withAccount?'<div class="sec"><h3>¿Quién administrará tu negocio?</h3></div><div class="plan-list">'+choice('self','Yo mismo','El dueño administra con su propia cuenta.')+choice('help','Otra persona me ayuda','El dueño conserva el control y puede invitar a alguien.')+'</div>'
    +(draft.management==='help'?'<div class="form"><div class="f"><label for="team-admin-name">Nombre del administrador</label><div class="inp"><input id="team-admin-name" maxlength="120" autocomplete="off" value="'+esc(draft.adminName)+'"></div></div><div class="f"><label for="team-admin-email">Correo electrónico</label><div class="inp"><input id="team-admin-email" type="email" maxlength="254" autocomplete="off" value="'+esc(draft.adminEmail)+'"></div></div></div><p class="helper">Se guarda una propuesta privada. El dueño decidirá si crea la invitación desde Ajustes. No se enviará ningún correo en este paso.</p>':''):'')
    +'<div class="sec"><h3>Agrega a las personas que ofrecen servicios</h3></div><p class="sub">Configura quiénes pueden recibir reservaciones. No necesitan una cuenta.</p>'
    +'<div class="hcard"><label style="display:flex;align-items:center;gap:10px"><input type="checkbox" id="team-owner-attends" '+(draft.ownerAttends?'checked':'')+'> <b>Agregarme como '+esc(role.toLowerCase())+'</b></label><p class="helper">El dueño también podrá recibir reservaciones y aparecer en la página del negocio.</p>'
    +(draft.ownerAttends?'<div class="f"><label for="team-owner-name">Nombre visible del dueño</label><div class="inp"><input id="team-owner-name" maxlength="40" value="'+esc(draft.ownerName)+'" autocomplete="off"></div></div>':'')+'</div>';
}
