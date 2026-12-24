import {roleAvatar} from './role-avatar.js';
import { esc } from '../util.js';
import { chooseMembership } from './access.js';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const permissionLabels=Object.freeze({
  'agenda.view':'Consultar agenda','agenda.manage':'Gestionar citas',
  'availability.manage':'Gestionar horarios y bloqueos','clients.manage':'Gestionar clientes',
  'professionals.manage':'Editar profesionales','professionals.disable':'Desactivar profesionales',
  'services.manage':'Gestionar servicios','prices.manage':'Cambiar precios',
  'finance.income':'Ver importes de las citas','finance.reports':'Consultar reportes financieros',
  'business.profile':'Editar perfil del negocio','business.brand':'Editar marca y logo',
});
const finance=key=>key==='finance.income'||key==='finance.reports';
const statusNames={pending:'Pendiente',accepted:'Aceptada',expired:'Vencida',revoked:'Revocada'};
const adminName=a=>a.name||'Administrador';
const button=(attr,label,kind='outline',disabled=false)=>'<button type="button" class="btn '+kind+' sm" '+attr+(disabled?' disabled':'')+'>'+esc(label)+'</button>';

export function rosterProjection(rows,invites){
  if(!Array.isArray(rows)||!Array.isArray(invites))throw Error('Respuesta inválida');
  const ids=new Set();
  return rows.map(r=>{
    if(!r||r.role!=='admin'||!UUID.test(r.user_id)||ids.has(r.user_id)||!(r.suspended_at===null||typeof r.suspended_at==='string'))throw Error('Membresía inválida');
    ids.add(r.user_id);
    const i=invites.find(x=>x.status==='accepted'&&x.accepted_by===r.user_id);
    return {id:r.user_id,name:i?.name||'',email:i?.email||'',suspended:r.suspended_at!==null};
  });
}
export function permissionProjection(raw){
  if(!raw||typeof raw.suspended!=='boolean'||!Array.isArray(raw.permissions))throw Error('Permisos inválidos');
  const seen=new Set();
  const out=raw.permissions.map(p=>{
    if(!p||!Object.hasOwn(permissionLabels,p.key)||seen.has(p.key)||typeof p.enabled!=='boolean'||typeof p.effective!=='boolean'||!(p.expires_at===null||typeof p.expires_at==='string'))throw Error('Permiso inválido');
    seen.add(p.key);
    return {key:p.key,enabled:p.enabled,effective:p.effective,expires_at:p.expires_at};
  });
  if(seen.size!==Object.keys(permissionLabels).length)throw Error('Catálogo incompleto');
  return {suspended:raw.suspended,permissions:out};
}
export function permittedChange(p,readOnly){
  // Allow revocation even when paused; financial grants wait for the verified MFA UI.
  return p.enabled||(!readOnly&&!finance(p.key));
}
function textPermission(p){
  if(!p.enabled)return 'No otorgado';
  if(p.effective)return p.expires_at?'Autorizado hasta '+p.expires_at.slice(0,10):'Autorizado';
  return p.expires_at?'Otorgado · no efectivo · vence '+p.expires_at.slice(0,10):'Otorgado · no efectivo';
}
export function renderOwnerTeam({roster=[],invites=[],selected=null,permissions=null,allowNew=false,readOnly=false,confirmation=null,busy=false,message='',error=false,draftName='',draftEmail='',onboardingDraft=null}){
  const admin=roster.find(a=>a.id===selected);
  const intro='<div class="eyebrow">Accesos</div><h1 class="h1" style="font-size:28px;margin-top:6px">Administradores y permisos</h1>';
  const feedback=message?'<p class="'+(error?'err':'sub')+'" role="status">'+esc(message)+'</p>':'';
  if(busy)return intro+feedback+'<p class="sub" role="status">Cargando…</p>';
  const refresh=button('data-ot-refresh','Actualizar');
  if(error)return intro+feedback+refresh;
  const list=roster.length?roster.map(a=>'<button type="button" class="setr" data-ot-select="'+esc(a.id)+'">'+roleAvatar('admin',null,40)+'<span class="t"><b>'+esc(adminName(a))+'</b><small>'+esc(a.suspended?'Suspendido':'Activo')+(a.email?' · '+esc(a.email):'')+'</small></span></button>').join(''):'<div class="empty">No hay administradores.</div>';
  const inv=invites.length?invites.map(i=>'<div class="row"><span class="t"><span class="n">'+esc(i.name)+'</span><span class="d">'+esc(i.email)+' · '+esc(statusNames[i.status]||'Desconocida')+'</span></span>'+(i.status==='pending'?button('data-ot-revoke="'+esc(i.id)+'"','Revocar'):'')+'</div>').join(''):'<div class="empty">Sin invitaciones.</div>';
  const form=allowNew?'<div class="hcard"><div class="hh">Invitar administrador</div><div class="f"><label for="ot-name">Nombre</label><div class="inp"><input id="ot-name" maxlength="120" autocomplete="name" value="'+esc(draftName)+'"></div></div><div class="f"><label for="ot-email">Correo electrónico</label><div class="inp"><input id="ot-email" type="email" maxlength="254" autocomplete="email" value="'+esc(draftEmail)+'"></div></div>'+button('data-ot-create','Crear invitación','primary')+'<p class="helper">Registra la invitación. El envío de correo aún no está habilitado.</p></div>':'<p class="helper">Tu plan no permite crear invitaciones en este momento.</p>';
  const proposal=onboardingDraft?'<div class="hcard"><div class="hh">Propuesta del alta</div><p class="sub">'+esc(onboardingDraft.name)+' · '+esc(onboardingDraft.email)+'</p><p class="helper">Todavía no tiene acceso. Confirma para registrar una invitación o descarta la propuesta. No se enviará correo todavía.</p><div class="btn-row">'+button('data-ot-draft-confirm','Crear invitación','primary',!allowNew)+button('data-ot-draft-discard','Descartar')+'</div></div>':'';
  const panel=admin&&permissions?'<div class="hcard"><div class="hh">'+esc(adminName(admin))+'</div><p class="sub">'+(permissions.suspended?'Acceso suspendido':'Acceso activo')+'</p><div class="list">'+permissions.permissions.map(p=>'<div class="row"><span class="t"><span class="n">'+esc(permissionLabels[p.key])+'</span><span class="d">'+esc(textPermission(p))+(finance(p.key)&&!p.enabled?' · Requiere verificación de identidad':'')+'</span></span>'+button('data-ot-permission="'+esc(p.key)+'"',p.enabled?'Revocar':'Otorgar',p.enabled?'outline':'primary',!permittedChange(p,readOnly))+'</div>').join('')+'</div><div class="btn-row">'+button('data-ot-suspend',permissions.suspended?'Reactivar acceso':'Suspender acceso','outline',readOnly&&permissions.suspended)+button('data-ot-remove','Quitar administrador','danger')+'</div></div>':'';
  if(confirmation)return intro+'<div class="hcard"><div class="hh">Confirmar cambio</div><p class="sub">'+esc(confirmation.text)+'</p><div class="btn-row">'+button('data-ot-confirm','Confirmar','primary')+button('data-ot-cancel','Volver')+'</div></div>';
  return intro+feedback+'<div class="setl">'+list+'</div>' +panel+proposal+form+'<div class="sec"><h3>Invitaciones</h3></div><div class="list">'+inv+'</div>'+refresh;
}

export function mountOwnerTeam(root,data,bid,options){
  if(!root||!UUID.test(bid))return;
  let model={...options,roster:[],invites:[],selected:null,permissions:null,confirmation:null,busy:true,message:'',error:false};
  const show=()=>{if(root.isConnected)root.innerHTML=renderOwnerTeam(model);};
  async function reload(selected=model.selected,message=''){
    Object.assign(model,{busy:true,error:false,message,confirmation:null,roster:[],invites:[],permissions:null,onboardingDraft:null});show();
    try{
      const access=chooseMembership(await data.team.businesses(),bid);
      if(access.kind!=='owner')throw Error('Acceso');
      const [rows,invites,draft]=await Promise.all([data.team.administrators(bid),data.team.listInvites(bid),data.team.onboardingDraft(bid)]);
      if(draft!==null&&(!draft||typeof draft.name!=='string'||typeof draft.email!=='string'))throw Error('Propuesta inválida');
      model.onboardingDraft=draft;
      if(!Array.isArray(invites)||invites.some(i=>!i||!UUID.test(i.id)||!Object.hasOwn(statusNames,i.status)))throw Error('Invitaciones inválidas');
      model.roster=rosterProjection(rows,invites);model.invites=invites;
      model.selected=model.roster.some(a=>a.id===selected)?selected:null;
      if(model.selected)model.permissions=permissionProjection(await data.team.permissions(bid,model.selected));
    }catch{
      Object.assign(model,{roster:[],invites:[],selected:null,permissions:null,onboardingDraft:null,error:true,message:'No se pudo consultar el equipo o cambió tu acceso.'});
    }finally{model.busy=false;show();}
  }
  function ask(text,execute){model.confirmation={text,execute};show();}
  function validName(name,email){return name.length>=1&&name.length<=120&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);}
  root.addEventListener('click',async e=>{
    const t=e.target.closest('button');if(!t||!root.contains(t)||model.busy||t.disabled)return;
    if(t.hasAttribute('data-ot-refresh'))return reload();
    if(t.hasAttribute('data-ot-cancel')){model.confirmation=null;show();return;}
    if(t.hasAttribute('data-ot-confirm')&&model.confirmation){
      const action=model.confirmation.execute;model.confirmation=null;model.busy=true;show();
      let message='Cambio registrado.';
      try{await action();}catch{message='No se pudo confirmar el cambio. Se actualizó el estado; revisa antes de repetir.';}
      return reload(model.selected,message);
    }
    if(model.confirmation||model.error)return;
    if(t.dataset.otSelect&&model.roster.some(a=>a.id===t.dataset.otSelect))return reload(t.dataset.otSelect);
    const admin=model.roster.find(a=>a.id===model.selected),p=model.permissions;
    if(t.dataset.otPermission&&admin&&p){
      const grant=p.permissions.find(x=>x.key===t.dataset.otPermission);
      if(grant&&permittedChange(grant,model.readOnly)){
        const enable=!grant.enabled;
        ask((enable?'Otorgar sin vencimiento: ':'Revocar: ')+permissionLabels[grant.key]+' a '+adminName(admin)+'?',()=>data.team.setPermission(bid,admin.id,grant.key,enable,null));
      }
      return;
    }
    if(t.hasAttribute('data-ot-suspend')&&admin&&p&&(!model.readOnly||!p.suspended)){
      const suspended=!p.suspended;
      ask((suspended?'Suspender':'Reactivar')+' el acceso de '+adminName(admin)+' a este negocio?',()=>data.team.suspend(bid,admin.id,suspended));return;
    }
    if(t.hasAttribute('data-ot-remove')&&admin&&p){
      ask('Quitar a '+adminName(admin)+' de este negocio. Se conservan las citas y su cuenta.',()=>data.team.removeAdmin(bid,admin.id));return;
    }
    const invite=model.invites.find(i=>i.id===t.dataset.otRevoke&&i.status==='pending');
    if(invite){ask('Revocar la invitación de '+invite.name+'?',()=>data.team.revokeInvite(bid,invite.id));return;}
    if(model.onboardingDraft && (t.hasAttribute('data-ot-draft-discard') || (model.allowNew&&t.hasAttribute('data-ot-draft-confirm')))){
      const confirm=t.hasAttribute('data-ot-draft-confirm');
      ask((confirm?'Crear invitación para ':'Descartar propuesta de ')+model.onboardingDraft.name+'?',()=>data.team.resolveOnboardingDraft(bid,confirm));return;
    }
    if(t.hasAttribute('data-ot-create')&&model.allowNew){
      const name=root.querySelector('#ot-name').value.trim(),email=root.querySelector('#ot-email').value.trim().toLowerCase();
      model.draftName=name;model.draftEmail=email;
      if(!validName(name,email)){model.message='Revisa el nombre y el correo electrónico.';show();return;}
      ask('Crear invitación para '+name+' ('+email+'). No se enviará correo todavía.',async()=>{await data.team.createInvite(bid,email,name);model.draftName='';model.draftEmail='';});
    }
  });
  reload();
}
