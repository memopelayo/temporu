import { createData } from '../../js/data/index.js?v=20270101appearance';
import {passwordRules, passwordRuleMessage} from '../../js/auth.js?v=20270101login';

const params = new URLSearchParams(location.search);
const allowedPaths = new Set(['/app/','/app','/app/index.html','/alta/','/alta','/alta/index.html','/app/admin/','/app/admin','/app/admin/index.html']);
function returnPath(value) {
  try {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/app/';
    const url = new URL(value, location.origin);
    if (url.origin !== location.origin || !allowedPaths.has(url.pathname)) return '/app/';
    return url.pathname + url.search;
  } catch { return '/app/'; }
}
const destination = returnPath(params.get('return'));
const isGeneric = /^\/app(?:\/index\.html|\/)?$/.test(destination.split('?')[0]) && !/[?&](?:n|pro|team|invite)=/.test(destination);
const isMasterEntry = /^\/(?:alta|app\/admin)(?:\/|$)/.test(destination);
const brand = params.get('brand') === 'salud' ? 'salud' : 'negocios';
const ui = window.TemporuLoginUI;
const mascot = window.TemporuMascot;
const recoveryLink=document.querySelector('[data-to-recovery]');
if(recoveryLink)recoveryLink.href='/alta/recuperar.html'+(brand==='salud'?'?brand=salud':'');
const form = document.getElementById('login-form');
const email = document.getElementById('login-email');
const password = document.getElementById('login-pass');
const button = document.getElementById('btn-submit');
const passError = document.getElementById('pass-err-text');
const emailError = document.getElementById('email-err-text');
let busy = false, navigating = false;
let data;
const el = id => document.getElementById(id);
let securityMode = params.get('security') === '1';
const localFlag = 'temporu-passkey-return-v1';
const offerFlag = 'temporu-passkey-offer-v1';
let authorizedMaster = false;
let authenticatedId = '';
const deviceKey='temporu-master-appearance-v1';
let appearanceRevision=0, appearanceTimer;
let appearanceMatch='';
function deviceToken(){try{return localStorage.getItem(deviceKey)||'';}catch{return '';}}
function storeDevice(token){try{if(token)localStorage.setItem(deviceKey,token);else localStorage.removeItem(deviceKey);}catch{return false;}return true;}
function setMasterDeviceLabel(){el('master-device-toggle').textContent=deviceToken()?'Olvidar este navegador':'Reconocer este navegador';}
async function rememberDevice(){
  if(!authorizedMaster||(await data.verifiedUser())?.id!==authenticatedId)throw new Error('La sesión cambió.');
  const token=await data.masterAppearanceIssue(deviceToken());
  if(!storeDevice(token)){await data.masterAppearanceForget(token);throw new Error('El navegador no permite guardar el reconocimiento.');}
}
function scheduleAppearance(){
  const revision=++appearanceRevision;clearTimeout(appearanceTimer);
  const value=email.value.trim().toLowerCase();
  if(appearanceMatch && appearanceMatch!==value){appearanceMatch='';ui.revertIdentity({instant:true});}
  if(appearanceMatch===value||!data?.masterAppearanceConfigured||busy||!deviceToken()||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)))return;
  appearanceTimer=setTimeout(async()=>{try{
    const recognized=await data.masterAppearanceCheck(deviceToken(),value);
    if(revision!==appearanceRevision||busy||email.value.trim().toLowerCase()!==value)return;
    if(recognized){appearanceMatch=value;ui.transformTo('master',{at:'pre-password',reason:'recognized-browser'});}
    else if(ui.getIdentity().brand==='master'){appearanceMatch='';ui.revertIdentity({instant:true});}
  }catch{}},250);
}
function getFlag(key) { try { return localStorage.getItem(key) === '1'; } catch { return false; } }
function flag(key, on) { try { if(on) localStorage.setItem(key,'1'); else localStorage.removeItem(key); } catch {} }
function cancelled(error) { return /NotAllowedError|AbortError|ABORTED|CANCELLED|CANCELED|cancelled|canceled/i.test([error?.name,error?.code,error?.message].join(' ')); }
function feedback(id,msg) { const n=el(id); n.textContent=msg; n.classList.toggle('is-visible',!!msg); }
function busyButton(n,on) { n.disabled=on; n.classList.toggle('is-loading',on); n.setAttribute('aria-busy',String(on)); }

function view(state) { document.body.dataset.view = state; }
function error(field, message) {
  const input = field === 'email' ? email : password;
  const label = field === 'email' ? emailError : passError;
  document.getElementById(field === 'email' ? 'field-email' : 'field-pass').classList.add('has-error');
  input.setAttribute('aria-invalid', 'true');
  label.textContent = message;
  view('error');
  mascot?.set('error');
}
function clearErrors() {
  for (const [field, input] of [['field-email',email],['field-pass',password]]) {
    document.getElementById(field).classList.remove('has-error');
    input.removeAttribute('aria-invalid');
  }
}
function setBusy(on) {
  busy = on;
  button.disabled = on;
  el('btn-use-passkey').disabled = on;
  el('btn-bio-enter').disabled = on;
  button.classList.toggle('is-loading', on);
  button.setAttribute('aria-busy', String(on));
  view(on ? 'loading' : 'first');
}
async function verifyMaster() {
  try { return (await data.isMaster())?.ok === true; }
  catch { return false; }
}
function success(authorizedMaster) {
  if(navigating)return;
  if (authorizedMaster) ui.transformTo('master', {at:'post-password', pose:'exito', instant:true});
  view('success');
  document.getElementById('banner-success').classList.add('is-visible');
  password.value = '';
  mascot?.celebrate();
  // Master-only bounded welcome; authorization is already complete and the dashboard still verifies independently.
  if (authorizedMaster && (isGeneric || brand === 'salud' || isMasterEntry)) {
    navigating=true;setBusy(true);view('success');
    const delay=window.matchMedia('(prefers-reduced-motion: reduce)').matches?350:1700;
    window.setTimeout(()=>location.replace(isMasterEntry ? destination : '/alta/'),delay);
    return;
  }
  if (brand === 'salud' && !isMasterEntry) {
    // No Salud account system is live yet. Never imply clinical access or route a patient to a tenant.
    document.getElementById('banner-success').classList.remove('is-visible');
    view('first');
    document.getElementById('access-help').replaceChildren(document.createTextNode('Temporu Salud aún no está disponible. '));
    const link = document.createElement('a'); link.href='/app/'; link.textContent='Ir a Temporu Negocios';
    document.getElementById('access-help').append(link);
    button.disabled = true;
    return;
  }
  if(authorizedMaster){navigating=true;setBusy(true);view('success');window.setTimeout(()=>location.replace(destination),window.matchMedia('(prefers-reduced-motion: reduce)').matches?350:1700);return;}
  location.replace(destination);
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || navigating || !data || data.kind !== 'supabase') return;
  clearErrors();
  const userEmail = email.value.trim();
  const secret = password.value;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) { email.focus(); error('email','Escribe un correo válido.'); return; }
  if (secret.length < 6) { password.focus(); error('pass','La contraseña lleva al menos 6 caracteres.'); return; }
  ++appearanceRevision;clearTimeout(appearanceTimer);
  setBusy(true);
  try {
    const response = await data.signIn(userEmail,secret);
    if (!response?.user) {
      setBusy(false);
      error('pass','El correo o la contraseña no coinciden. Revísalos o recupera tu acceso.');
      return;
    }
    await authenticated(response.user, true);
  } catch {
    setBusy(false);
    error('pass','No se pudo iniciar sesión. Revisa tu conexión e inténtalo nuevamente.');
  }
});
for (const input of [email,password]) input.addEventListener('input',()=>input.removeAttribute('aria-invalid'));
try {
  // The visual theme is not an authorization signal. No email/role lookup before auth.
  ui.transformTo(brand,{instant:true, noMascotSwap:false});
  ui.setCapability('generic');
  mascot?.playIntro();
  data = createData({passkeys:true});
  if (data.kind !== 'supabase') throw new Error('No hay conexión de autenticación.');
  button.disabled = false;
  el('forget-master-browser').hidden=!deviceToken()||!data.masterAppearanceConfigured;
  scheduleAppearance();
  // Production uses the established password adapter. A query string cannot enable QA features.
  securityMode = securityMode && data.passkeysConfigured === true;
  if (data.passkeysConfigured) {
    if (data.passkeysAvailable) {
      document.querySelector('.optin').hidden=false;
      el('btn-use-passkey').hidden=false;
    } else { el('banner-unsupported').classList.add('is-visible'); }
    if(securityMode) {
      const user=await data.verifiedUser();
      if(user) await authenticated(user,false);
    } else if(data.passkeysAvailable && getFlag(localFlag)){
      ui.setUser({name:''});
      view('bio');
      document.querySelector('[data-user="switch"]').textContent='¿Otra cuenta?';
    }
  } else if (securityMode) {
    feedback('settings-feedback','Las llaves de acceso aún no están disponibles.');
    view('settings');
    el('btn-add-passkey').disabled=true;
    el('security-back').href=destination;
  }
} catch {
  button.disabled = true;
  error('pass','No se pudo conectar con Temporu. Vuelve a cargar la página.');
}

async function authenticated(user, byPassword) {
  authenticatedId = user.id;
  authorizedMaster = await verifyMaster();
  if(authorizedMaster) ui.transformTo('master',{at:'post-password',instant:true,user:{name:user.name||''}});
  else if(ui.getIdentity().brand==='master')ui.revertIdentity({instant:true});
  password.value='';
  // For Salud only Master is live. Keep that division a visual preview.
  if(brand==='salud'&&!authorizedMaster){success(false);return;}
  if(securityMode){await showSettings();return;}
  const offerPasskey=byPassword&&data.passkeysAvailable&&(el('optin-bio').checked||!getFlag(offerFlag));
  let knownMasterDevice=false;
  if(authorizedMaster&&data.masterAppearanceConfigured&&deviceToken()){
    try{knownMasterDevice=await data.masterAppearanceCheck(deviceToken(),user.email);}catch{}
  }
  const offerMaster=authorizedMaster&&data.masterAppearanceConfigured&&!knownMasterDevice;
  if(offerPasskey||offerMaster){
    if(offerPasskey)flag(offerFlag,true);
    const offer=document.querySelector('.view-offer');
    offer.querySelector('.offer-head').hidden=!offerPasskey;
    offer.querySelector('.sync-note').hidden=!offerPasskey;
    el('btn-enroll').hidden=!offerPasskey;
    el('master-remember').hidden=!offerMaster;
    el('master-remember-check').checked=false;
    if(!offerPasskey){el('btn-skip').querySelector('.lbl').textContent='Continuar al centro de control';el('btn-skip').classList.replace('btn-line','btn-solid');}
    setBusy(false);view('offer');
    (offerPasskey?el('btn-enroll'):el('master-remember-check')).focus();
    return;
  }
  success(authorizedMaster);
}

async function maybeRemember(){
  if(!el('master-remember').hidden&&el('master-remember-check').checked){await rememberDevice();el('master-remember-check').checked=false;}
}
el('btn-skip').addEventListener('click',async()=>{
  if(busy||navigating)return;
  busy=true;el('btn-skip').disabled=true;el('btn-enroll').disabled=true;
  try{await maybeRemember();success(authorizedMaster);}
  catch{feedback('offer-status','No pudimos reconocer este navegador. Desmarca la opción para continuar.');}
  finally{if(!navigating){busy=false;el('btn-skip').disabled=false;el('btn-enroll').disabled=false;}}
});
el('btn-enroll').addEventListener('click',async()=>{
  if(busy)return;
  busy=true; busyButton(el('btn-enroll'),true); el('btn-skip').disabled=true; feedback('offer-status','');
  try{
    await maybeRemember();
    if((await data.verifiedUser())?.id!==authenticatedId)throw new Error('La sesión cambió.');
    await data.registerPasskey();
    flag(localFlag,true);
    success(authorizedMaster);
  }catch(e){
    feedback('offer-status',cancelled(e)?'Cancelaste la configuración. Puedes continuar sin llave.':'No pudimos configurar tu llave. Intenta de nuevo o continúa con contraseña.');
    mascot?.set('error');
  }finally{busy=false;busyButton(el('btn-enroll'),false);el('btn-skip').disabled=false;}
});
el('btn-use-passkey').addEventListener('click',()=>{if(!busy){view('bio');el('btn-bio-enter').focus();}});
function usePassword(change=false){
  if(busy)return;
  if(change){flag(localFlag,false);ui.revertIdentity({clearInputs:true});}
  view('first');email.focus();
}
el('btn-use-password').addEventListener('click',()=>usePassword());
el('btn-change-account').addEventListener('click',e=>{e.preventDefault();usePassword(true);});
el('btn-bio-enter').addEventListener('click',async()=>{
  if(busy||!data?.passkeysAvailable)return;
  busy=true;
  busyButton(el('btn-bio-enter'),true);
  el('btn-use-password').disabled=true;
  view('bio');
  for(const id of ['banner-bio-error','banner-bio-cancel'])el(id).classList.remove('is-visible');
  try{
    const result=await data.signInPasskey();
    flag(localFlag,true);
    await authenticated(result.user,false);
  }catch(e){
    const cancel=cancelled(e);
    view(cancel?'bio-cancel':'bio-error');
    el(cancel?'banner-bio-cancel':'banner-bio-error').classList.add('is-visible');
    if(!cancel)mascot?.set('error');
  }finally{busy=false;busyButton(el('btn-bio-enter'),false);el('btn-use-password').disabled=false;}
});

async function showSettings(){
  busy=false;
  el('security-back').href=authorizedMaster && isGeneric?'/alta/':destination;
  el('btn-add-passkey').disabled=!data.passkeysAvailable;
  view('settings');
  el('master-device-card').hidden=!authorizedMaster;
  if(authorizedMaster)setMasterDeviceLabel();
  for(const id of ['account-password-card','account-sessions-card','account-activity-card'])el(id).hidden=false;
  el('account-master-protection').hidden=!authorizedMaster;
  await Promise.all([refreshKeys(),refreshOverview()]);
}
async function refreshKeys(){
  const list=el('passkey-list');
  list.replaceChildren();
  const empty=msg=>{const row=document.createElement('li');row.textContent=msg;list.append(row);};
  try {
    const keys=await data.listPasskeys();
    if(!keys.length){flag(localFlag,false);empty('Aún no tienes llaves de acceso.');return;}
    for(const key of keys){
      const row=document.createElement('li');row.className='passkey-row';
      const details=document.createElement('div');
      const title=document.createElement('strong');title.textContent=key.friendly_name||'Llave de acceso';
      const meta=document.createElement('p');meta.className='note';meta.textContent=key.created_at?'Creada: '+new Date(key.created_at).toLocaleDateString('es-MX'):'';
      details.append(title,meta);
      const actions=document.createElement('div');
      const rename=document.createElement('button');rename.type='button';rename.className='btn btn-line btn-sm';rename.textContent='Renombrar';
      const remove=document.createElement('button');remove.type='button';remove.className='btn btn-line btn-sm';remove.textContent='Eliminar';
      rename.addEventListener('click',async()=>{const value=window.prompt('Nuevo nombre de la llave',key.friendly_name||'');if(!value?.trim()||value.length>120)return;await changeKey(()=>data.renamePasskey(key.id,value.trim()),'Nombre actualizado.');});
      remove.addEventListener('click',async()=>{if(!window.confirm('¿Eliminar esta llave de acceso de tu cuenta? Podrás seguir entrando con contraseña.'))return;await changeKey(()=>data.deletePasskey(key.id),'Llave eliminada.');});
      actions.append(rename,remove);row.append(details,actions);list.append(row);
    }
  }catch{empty('No se pudo consultar la lista. Vuelve a cargar la página.');}
}
async function changeKey(action,msg){
  if(busy)return;
  busy=true;el('btn-add-passkey').disabled=true;
  try{if((await data.verifiedUser())?.id!==authenticatedId)throw new Error('La sesión cambió.');await action();feedback('settings-feedback',msg);await refreshKeys();}
  catch{feedback('settings-feedback','No se pudo completar el cambio. Intenta de nuevo.');}
  finally{busy=false;el('btn-add-passkey').disabled=!data.passkeysAvailable;}
}
el('btn-add-passkey').addEventListener('click',()=>changeKey(async()=>{await data.registerPasskey();flag(localFlag,true);},'Llave de acceso agregada.'));

email.addEventListener('input',scheduleAppearance);
email.addEventListener('change',scheduleAppearance);
el('forget-master-browser').addEventListener('click',async e=>{
 e.preventDefault();if(busy||navigating)return;
 const token=deviceToken();if(!token)return;
 ++appearanceRevision;clearTimeout(appearanceTimer);storeDevice('');appearanceMatch='';
 el('forget-master-browser').hidden=true;if(ui.getIdentity().brand==='master')ui.revertIdentity({instant:true});
 try{await data.masterAppearanceForget(token);}catch{} // local recognition remains disabled even if offline
});
el('master-device-toggle').addEventListener('click',async()=>{
 if(busy||!authorizedMaster)return;
 busy=true;el('master-device-toggle').disabled=true;
 try{const token=deviceToken();if(token){await data.masterAppearanceForget(token);storeDevice('');}else await rememberDevice();setMasterDeviceLabel();feedback('settings-feedback',token?'Reconocimiento eliminado.':'Navegador reconocido durante 30 días.');}
 catch{feedback('settings-feedback','No se pudo cambiar el reconocimiento. Intenta de nuevo.');}
 finally{busy=false;el('master-device-toggle').disabled=false;}
});

const accountForm=()=>el('account-password-form');
function accountMessage(message,error=false){
  const n=el('account-password-feedback');n.textContent=message;n.dataset.error=String(error);
}
function paintAccountRules(){
  const rules=passwordRules(el('account-new').value);
  el('account-rule-length').dataset.met=String(rules.length);
  el('account-rule-upper').dataset.met=String(rules.upper);
  return rules;
}
function resetAccountPassword(){
  accountForm().reset();
  for(const input of accountForm().querySelectorAll('input[type="text"][autocomplete$="password"]'))input.type='password';
  for(const b of accountForm().querySelectorAll('.toggle-pass')){b.setAttribute('aria-pressed','false');b.setAttribute('aria-label','Mostrar contraseña');}
  el('account-nonce-wrap').hidden=true;paintAccountRules();
}
function accountError(error){
  const code=error?.code;
  if(code==='current_password_mismatch'||code==='current_password_required'||code==='invalid_credentials')return 'La contraseña actual no es correcta.';
  if(code==='same_password')return 'Tu nueva contraseña debe ser distinta de la actual.';
  if(code==='weak_password')return 'Elige una contraseña más segura.';
  if(code==='reauthentication_not_valid'||code==='otp_expired')return 'El código no es válido o ha vencido. Solicita otro.';
  return 'No pudimos completar el cambio. Revisa tu sesión o vuelve a intentarlo.';
}
el('account-password-toggle').addEventListener('click',()=>{
  if(busy)return;
  const open=accountForm().hidden;
  accountForm().hidden=!open;el('account-password-toggle').setAttribute('aria-expanded',String(open));el('account-password-toggle').textContent=open?'Cancelar':'Cambiar contraseña';
  if(open){resetAccountPassword();accountMessage('');el('account-current').focus();}
  else{resetAccountPassword();accountMessage('');}
});
el('account-new').addEventListener('input',paintAccountRules);
accountForm().addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!authenticatedId)return;
  const current=el('account-current').value,secret=el('account-new').value,repeat=el('account-repeat').value,nonce=el('account-nonce').value.trim();
  const rules=paintAccountRules();
  if(!current){accountMessage('Escribe tu contraseña actual.',true);el('account-current').focus();return;}
  if(!rules.length||!rules.upper){accountMessage(passwordRuleMessage(rules),true);el('account-new').focus();return;}
  if(current===secret){accountMessage('Tu nueva contraseña debe ser distinta de la actual.',true);return;}
  if(secret!==repeat){accountMessage('Las contraseñas nuevas no coinciden.',true);el('account-repeat').focus();return;}
  if(!el('account-nonce-wrap').hidden&&!nonce){accountMessage('Solicita e introduce el código de seguridad.',true);return;}
  busy=true;busyButton(el('account-save-password'),true);accountMessage('');
  try{
    await data.updateOwnPassword(authenticatedId,current,secret,nonce);
    resetAccountPassword();accountMessage('Contraseña actualizada. Revisa tus sesiones y cierra las que ya no utilizas.');
    await refreshOverview();
  }catch(e){
    if(e?.code==='reauthentication_needed'){el('account-nonce-wrap').hidden=false;accountMessage('Necesitamos una comprobación adicional. Solicita un código a tu correo.');}
    else accountMessage(accountError(e),true);
  }finally{busy=false;busyButton(el('account-save-password'),false);}
});
el('account-send-nonce').addEventListener('click',async()=>{
  if(busy||!authenticatedId)return;busy=true;busyButton(el('account-send-nonce'),true);
  try{await data.requestPasswordNonce(authenticatedId);accountMessage('Código solicitado. Revisa tu correo y escribe el código.');el('account-nonce').focus();}
  catch{accountMessage('No pudimos enviar el código. Espera un momento e inténtalo de nuevo.',true);}
  finally{busy=false;busyButton(el('account-send-nonce'),false);}
});
function formatSecurityDate(value){
  const d=new Date(value);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(d):'Fecha no disponible';
}
function accountRow(list,title,description){
  const row=document.createElement('li'),b=document.createElement('strong'),small=document.createElement('small');b.textContent=title;small.textContent=description;row.append(b,small);list.append(row);
}
async function refreshOverview(){
  const sessions=el('account-sessions'),activity=el('account-activity'),uid=authenticatedId;
  sessions.replaceChildren();activity.replaceChildren();
  accountRow(sessions,'Consultando sesiones…','');accountRow(activity,'Consultando actividad…','');
  const labels={login:'Inicio de sesión',logout:'Cierre de sesión',user_updated_password:'Contraseña actualizada',user_recovery_requested:'Recuperación solicitada',user_reauthenticate_requested:'Verificación adicional solicitada',passkey_created:'Llave de acceso agregada',passkey_updated:'Llave de acceso actualizada',passkey_deleted:'Llave de acceso eliminada',factor_unenrolled:'Factor de seguridad retirado',factor_updated:'Factor de seguridad actualizado',identity_linked:'Método de acceso vinculado',identity_unlinked:'Método de acceso desvinculado'};
  try{
    const result=await data.accountSecurityOverview(uid);
    if(uid!==authenticatedId)return;
    sessions.replaceChildren();activity.replaceChildren();
    for(const s of result.sessions){accountRow(sessions,(s.device||'Dispositivo')+(s.this_session?' · Esta sesión':''),'Última renovación: '+formatSecurityDate(s.last_seen));}
    if(!result.sessions.length)accountRow(sessions,'Sin sesiones registradas','');
    for(const a of result.activity){if(labels[a.action])accountRow(activity,labels[a.action],formatSecurityDate(a.created_at));}
    if(!activity.children.length)accountRow(activity,'Aún no hay actividad registrada','Solo se muestran eventos disponibles en el registro del proveedor.');
  }catch{
    sessions.replaceChildren();activity.replaceChildren();
    accountRow(sessions,'No se pudieron consultar las sesiones','Puedes utilizar los botones para cerrar sesiones.');
    accountRow(activity,'No se pudo consultar la actividad','Vuelve a intentar más tarde.');
  }
}
el('account-refresh').addEventListener('click',async()=>{if(busy)return;busy=true;busyButton(el('account-refresh'),true);try{await refreshOverview();}finally{busy=false;busyButton(el('account-refresh'),false);}});
async function closeSecuritySessions(scope){
  if(busy||!authenticatedId)return;
  const all=scope==='global';
  if(!window.confirm(all?'¿Cerrar todas las sesiones, incluida esta? Tendrás que iniciar sesión de nuevo.':'¿Cerrar las otras sesiones de tu cuenta? Esta sesión seguirá abierta.'))return;
  busy=true;const button=el(all?'account-close-all':'account-close-others');busyButton(button,true);
  try{
    await data.closeAccountSessions(authenticatedId,scope);
    if(all){authenticatedId='';resetAccountPassword();flag(localFlag,false);location.replace('/app/login/?return='+encodeURIComponent(destination)+(brand==='salud'?'&brand=salud':''));return;}
    feedback('settings-feedback','Se solicitó el cierre de las otras sesiones.');await refreshOverview();
  }catch{feedback('settings-feedback','No se pudo confirmar el cierre de sesiones. Intenta de nuevo.');}
  finally{busy=false;busyButton(button,false);}
}
el('account-close-others').addEventListener('click',()=>closeSecuritySessions('others'));
el('account-close-all').addEventListener('click',()=>closeSecuritySessions('global'));
