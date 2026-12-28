import {roleAvatar} from './role-avatar.js?v=c73b3ba3dc';
import { esc } from '../util.js?v=4eeeb7f0e3';
import { chooseMembership } from './access.js?v=561b849608';
import { permissionLabels, permissionDescriptions, permissionPickerHtml, readPermissionPicker, DEFAULT_INVITE_PERMISSIONS, normalizePermissionList } from '../admin-permissions.js?v=a4732b06b2';
import { copyText } from '../dom.js?v=dee1b89adc';

export { permissionLabels };
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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
export function permittedChange(p,readOnly,mfaAvailable=false){
  return p.enabled||(!readOnly&&(!finance(p.key)||mfaAvailable));
}
function textPermission(p){
  if(!p.enabled)return 'No otorgado';
  if(p.effective)return p.expires_at?'Autorizado hasta '+p.expires_at.slice(0,10):'Autorizado';
  return p.expires_at?'Otorgado · no efectivo · vence '+p.expires_at.slice(0,10):'Otorgado · no efectivo';
}
function invitePermissionKeys(invite){
  const explicit=normalizePermissionList(invite&&invite.permissions);
  return explicit.length?explicit:DEFAULT_INVITE_PERMISSIONS.slice();
}
function invitePermissionsHtml(invite){
  if(!invite||invite.status!=='pending')return '';
  const explicit=normalizePermissionList(invite.permissions);
  const keys=invitePermissionKeys(invite);
  const notice=explicit.length?'':'<p class="helper">Esta invitación no trae permisos explícitos. Usará los permisos base.</p>';
  return '<div class="invite-perms" data-invite-perms="'+esc(invite.id)+'"><div class="invite-perms-title">Permisos asignados</div>'
    +notice
    +'<ul>'+keys.map(k=>'<li><b>'+esc(permissionLabels[k]||k)+'</b><small>'+esc(permissionDescriptions[k]||'')+'</small></li>').join('')+'</ul></div>';
}
export function renderOwnerTeam({roster=[],invites=[],selected=null,permissions=null,allowNew=false,readOnly=false,confirmation=null,busy=false,message='',error=false,draftName='',draftEmail='',onboardingDraft=null,mfaAvailable=false,stepUp=null}){
  const admin=roster.find(a=>a.id===selected);
  const intro='<div class="eyebrow" data-tour="team-access">Accesos</div><h1 class="h1" style="font-size:28px;margin-top:6px">Administradores y permisos</h1>';
  const feedback=message?'<p class="'+(error?'err':'sub')+'" role="status">'+esc(message)+'</p>':'';
  if(busy)return intro+feedback+'<p class="sub" role="status">Cargando…</p>';
  const refresh=button('data-ot-refresh','Actualizar');
  if(error)return intro+feedback+refresh;
  const pending=invites.filter(i=>i.status==='pending');
  const slotTaken=roster.length>0||pending.length>0;
  const canInvite=allowNew&&!slotTaken;
  const list=roster.length?roster.map(a=>'<button type="button" class="setr" data-ot-select="'+esc(a.id)+'">'+roleAvatar('admin',null,40)+'<span class="t"><b>'+esc(adminName(a))+'</b><small>'+esc(a.suspended?'Suspendido':'Activo')+(a.email?' · '+esc(a.email):'')+'</small></span></button>').join('')
    :(pending.length?'<div class="empty">Hay una invitación pendiente. Todavía no entra como administrador.</div>':'<div class="empty">No hay administradores.</div>');
  const inv=invites.length?invites.map(i=>'<div class="invite-row"><div class="t"><span class="n">'+esc(i.name)+'</span><span class="d">'+esc(i.email)+' · '+esc(statusNames[i.status]||'Desconocida')+'</span></div>'
    +invitePermissionsHtml(i)
    +(i.status==='pending'?'<div class="invite-actions">'+button('data-ot-copy="'+esc(i.id)+'"','Copiar liga')+button('data-ot-revoke="'+esc(i.id)+'"','Revocar')+'</div>':'')+'</div>').join(''):'<div class="empty">Sin invitaciones.</div>';
  const form=canInvite?'<div class="hcard"><div class="hh">Invitar administrador</div><div class="f"><label for="ot-name">Nombre</label><div class="inp"><input id="ot-name" maxlength="120" autocomplete="name" value="'+esc(draftName)+'"></div></div><div class="f"><label for="ot-email">Correo electrónico</label><div class="inp"><input id="ot-email" type="email" maxlength="254" autocomplete="email" value="'+esc(draftEmail)+'"></div></div><div class="sec"><h3>Permisos</h3></div>'+permissionPickerHtml(DEFAULT_INVITE_PERMISSIONS,'owner')+button('data-ot-create','Enviar invitación','primary')+'<p class="helper">Se envía el correo y puedes copiar la liga para compartirla por <i>WhatsApp</i>.</p></div>'
    :(allowNew?'<p class="helper">Team admite un administrador. Si hay uno activo o una invitación pendiente, no se puede invitar a otra persona.</p>':'<p class="helper">Tu plan no permite crear invitaciones en este momento.</p>');
  const proposal=onboardingDraft?'<div class="hcard"><div class="hh">Propuesta del alta</div><p class="sub">'+esc(onboardingDraft.name)+' · '+esc(onboardingDraft.email)+'</p><p class="helper">Todavía no tiene acceso. Confirma para enviar la invitación o descarta la propuesta.</p><div class="btn-row">'+button('data-ot-draft-confirm','Enviar invitación','primary',!allowNew||slotTaken)+button('data-ot-draft-discard','Descartar')+'</div></div>':'';
  const panel=admin&&permissions?'<div class="hcard"><div class="hh">'+esc(adminName(admin))+'</div><p class="sub">'+(permissions.suspended?'Acceso suspendido':'Acceso activo')+'</p><div class="list">'+permissions.permissions.map(p=>'<div class="row perm-edit"><span class="t"><span class="n">'+esc(permissionLabels[p.key])+'</span><span class="d">'+esc(permissionDescriptions[p.key]||'')+'</span><span class="d">'+esc(textPermission(p))+(finance(p.key)&&!p.enabled?' · Requiere verificación de identidad':'')+'</span></span>'+button('data-ot-permission="'+esc(p.key)+'"',p.enabled?'Revocar':'Otorgar',p.enabled?'outline':'primary',!permittedChange(p,readOnly,mfaAvailable&&allowNew&&!permissions.suspended))+'</div>').join('')+'</div><div class="btn-row">'+button('data-ot-suspend',permissions.suspended?'Reactivar acceso':'Suspender acceso','outline',readOnly&&permissions.suspended)+button('data-ot-remove','Quitar administrador','danger')+'</div></div>':'';
  if(stepUp)return intro+feedback+renderStepUp(stepUp);
  if(confirmation)return intro+'<div class="hcard"><div class="hh">Confirmar cambio</div><p class="sub">'+esc(confirmation.text)+'</p><div class="btn-row">'+button('data-ot-confirm','Confirmar','primary')+button('data-ot-cancel','Volver')+'</div></div>';
  return intro+feedback+'<div class="setl">'+list+'</div>' +panel+proposal+form+'<div class="sec"><h3>Invitaciones</h3></div><div class="list">'+inv+'</div>'+refresh;
}

function renderStepUp(m){
  const header='<div class="hcard"><div class="hh">Verifica tu identidad</div><p class="sub">Otorgar '+esc(permissionLabels[m.key])+' a '+esc(m.adminName)+' sin vencimiento. Podrás revocarlo en cualquier momento.</p>';
  const cancel=button('data-ot-mfa-cancel','Volver');
  if(!m.factors)return header+cancel+'</div>';
  if(!m.enrollment&&!m.factors.verified.length){
    if(m.factors.pending.length)return header+'<p class="note">Hay una configuración de autenticador incompleta. Si no la estás usando en otra ventana, puedes descartarla y empezar de nuevo.</p>'+m.factors.pending.map(f=>button('data-ot-mfa-discard="'+esc(f.id)+'"','Descartar configuración incompleta','outline')).join('')+cancel+'</div>';
    return header+'<p class="sub">Configura una aplicación autenticadora una sola vez. No se requiere SMS ni un servicio de pago. Conserva el acceso a tu autenticador; Temporu no tiene códigos de recuperación.</p>'+button('data-ot-mfa-enroll','Configurar autenticador','primary')+cancel+'</div>';
  }
  const setup=m.enrollment?'<p class="sub">Agrega Temporu en tu aplicación autenticadora. Escanea el código desde otro dispositivo o copia la clave de configuración manual en tu teléfono. No la compartas.</p>'+
    (m.enrollment.qr?'<img class="mfa-qr" alt="Código QR para configurar el autenticador" src="'+esc(m.enrollment.qr)+'">':'')+
    '<div class="f"><label for="ot-mfa-secret">Clave de configuración manual</label><div class="inp"><input id="ot-mfa-secret" readonly autocapitalize="off" spellcheck="false" value="'+esc(m.enrollment.secret)+'"></div></div><p class="helper">Al verificar por primera vez, Supabase puede cerrar otras sesiones de esta cuenta.</p>':
    '<div class="f"><label for="ot-mfa-factor">Autenticador</label><div class="inp"><select id="ot-mfa-factor">'+m.factors.verified.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name)+'</option>').join('')+'</select></div></div>';
  return header+setup+'<div class="f"><label for="ot-mfa-code">Código de 6 dígitos de tu autenticador</label><div class="inp"><input id="ot-mfa-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" type="text" pattern="[0-9]{6}"></div></div><div class="btn-row">'+button('data-ot-mfa-verify','Verificar y otorgar','primary')+cancel+'</div></div>';
}
export function mountOwnerTeam(root,data,bid,options){
  if(!root||!UUID.test(bid))return;
  let model={...options,roster:[],invites:[],selected:null,permissions:null,confirmation:null,busy:true,message:'',error:false,stepUp:null,mfaAvailable:!!data.team.mfa};
  const show=()=>{if(root.isConnected)root.innerHTML=renderOwnerTeam(model);};
  async function reload(selected=model.selected,message=''){
    Object.assign(model,{busy:true,error:false,message,confirmation:null,stepUp:null,roster:[],invites:[],permissions:null,onboardingDraft:null});show();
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
  const alive=()=>root.isConnected;
  async function checkTarget(m){
    if(!alive()||model.readOnly||!model.allowNew||!finance(m.key))throw Error('Acceso');
    const access=chooseMembership(await data.team.businesses(),bid);
    if(!alive()||access.kind!=='owner')throw Error('Acceso');
    const p=permissionProjection(await data.team.permissions(bid,m.adminId));
    if(!alive()||p.suspended||p.permissions.find(x=>x.key===m.key)?.enabled!==false)throw Error('Permiso actualizado');
  }
  async function startStepUp(admin,grant){
    const m={adminId:admin.id,adminName:adminName(admin),key:grant.key,factors:null,enrollment:null};
    Object.assign(model,{busy:true,stepUp:m,message:''});show();
    try{
      await checkTarget(m);m.factors=await data.team.mfa.list();
      if(!alive())return;
    }catch{return reload(admin.id,'No se pudo iniciar la verificación. Comprueba tu acceso y vuelve a intentar.');}
    model.busy=false;show();
  }
  async function mfaAction(t){
    const m=model.stepUp;if(!m||!m.factors)return;
    const factorId=m.enrollment?.id||root.querySelector('#ot-mfa-factor')?.value;
    const code=root.querySelector('#ot-mfa-code')?.value?.trim();
    const verify=t.hasAttribute('data-ot-mfa-verify');
    if(verify&&(!/^\d{6}$/.test(code||'')||!factorId)){model.message='Introduce los seis dígitos de tu autenticador.';show();return;}
    model.busy=true;model.message='';show();
    try{
      await checkTarget(m);
      if(t.hasAttribute('data-ot-mfa-enroll')){
        if(m.enrollment||m.factors.verified.length||m.factors.pending.length)throw Error('Estado');
        const enrollment=await data.team.mfa.enroll(m.factors.userId);
        if(!alive())return;m.enrollment=enrollment;
      }else if(t.dataset.otMfaDiscard){
        if(m.enrollment||!m.factors.pending.some(f=>f.id===t.dataset.otMfaDiscard))throw Error('Estado');
        await data.team.mfa.discardPending(m.factors.userId,t.dataset.otMfaDiscard);
        if(!alive())return;m.factors=await data.team.mfa.list(m.factors.userId);
      }else if(verify){
        await data.team.mfa.verify(m.factors.userId,factorId,code,!!m.enrollment);
        // Verified account enrollment is separate from the permission. Drop material now.
        m.enrollment=null;
        if(!alive())return;
        try{
          await checkTarget(m);
          await data.team.mfa.assertIdentity(m.factors.userId);
          if(!alive())return;
          await data.team.setPermission(bid,m.adminId,m.key,true,null);
        }catch{return reload(m.adminId,'No se confirmó el permiso. Revisa el estado antes de volver a intentar.');}
        return reload(m.adminId,'Permiso otorgado.');
      }
    }catch{
      // Do not repeat an uncertain permission mutation. On factor errors re-list only after a new explicit action.
      if(!verify)return reload(m.adminId,'No se confirmó la configuración. Revisa el estado antes de repetir.');
      model.message='No se confirmó el código o cambió tu acceso. Intenta con un código nuevo; no se solicitó el permiso.';
    }finally{if(model.stepUp===m){model.busy=false;show();}}
  }
  root.addEventListener('click',async e=>{
    const t=e.target.closest('button');if(!t||!root.contains(t)||model.busy||t.disabled)return;
    if(model.stepUp){
      if(t.hasAttribute('data-ot-mfa-cancel')){model.stepUp=null;model.message='';show();return;}
      if(t.hasAttribute('data-ot-mfa-enroll')||t.hasAttribute('data-ot-mfa-verify')||t.dataset.otMfaDiscard)return mfaAction(t);
      return;
    }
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
      if(grant&&permittedChange(grant,model.readOnly,model.mfaAvailable&&model.allowNew&&!p.suspended)){
        const enable=!grant.enabled;
        if(enable&&finance(grant.key))return startStepUp(admin,grant);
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
    if(t.dataset.otCopy){
      const link=(location.origin||'https://temporu.com')+'/app/?team=select';
      copyText(link).then(()=>{model.message='Liga copiada. Compártela por WhatsApp si el correo no llegó.';show();});
      return;
    }
    if(model.onboardingDraft && (t.hasAttribute('data-ot-draft-discard') || (model.allowNew&&t.hasAttribute('data-ot-draft-confirm')))){
      const confirm=t.hasAttribute('data-ot-draft-confirm');
      ask((confirm?'Enviar invitación a ':'Descartar propuesta de ')+model.onboardingDraft.name+'?',async()=>{
        const result=await data.team.resolveOnboardingDraft(bid,confirm);
        if(confirm&&result&&result.id&&data.sendAdminInvite) await data.sendAdminInvite(bid,result.id);
      });return;
    }
    if(t.hasAttribute('data-ot-create')&&model.allowNew){
      const name=root.querySelector('#ot-name').value.trim(),email=root.querySelector('#ot-email').value.trim().toLowerCase();
      const perms=readPermissionPicker(root);
      model.draftName=name;model.draftEmail=email;
      if(!validName(name,email)){model.message='Revisa el nombre y el correo electrónico.';show();return;}
      ask('Enviar invitación a '+name+' ('+email+').',async()=>{
        const created=await data.team.createInvite(bid,email,name,perms);
        if(created&&created.id&&data.sendAdminInvite) await data.sendAdminInvite(bid,created.id);
        model.draftName='';model.draftEmail='';
      });
    }
  });
  reload();
}
