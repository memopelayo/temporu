import { createData } from '../../js/data/index.js?v=20270101masterlogin';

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
let busy = false;
let data;
const el = id => document.getElementById(id);
const securityMode = params.get('security') === '1';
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
  if(!data?.passkeysConfigured||busy||!deviceToken()||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)))return;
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
  if (authorizedMaster) ui.transformTo('master', {at:'post-password', pose:'exito', instant:true});
  view('success');
  document.getElementById('banner-success').classList.add('is-visible');
  password.value = '';
  mascot?.celebrate();
  // Real navigation is not gated by animation duration. The admin boot independently verifies its RPC.
  if (authorizedMaster && (isGeneric || brand === 'salud' || isMasterEntry)) {
    location.replace(isMasterEntry ? destination : '/alta/');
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
  location.replace(destination);
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !data || data.kind !== 'supabase') return;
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
  if(authorizedMaster&&data.passkeysConfigured&&deviceToken()){
    try{knownMasterDevice=await data.masterAppearanceCheck(deviceToken(),user.email);}catch{}
  }
  const offerMaster=authorizedMaster&&data.passkeysConfigured&&!knownMasterDevice;
  if(offerPasskey||offerMaster){
    if(offerPasskey)flag(offerFlag,true);
    const offer=document.querySelector('.view-offer');
    offer.querySelector('.offer-head').hidden=!offerPasskey;
    offer.querySelector('.sync-note').hidden=!offerPasskey;
    el('btn-enroll').hidden=!offerPasskey;
    el('master-remember').hidden=!offerMaster;
    el('master-remember-check').checked=false;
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
  if(busy)return;
  busy=true;el('btn-skip').disabled=true;el('btn-enroll').disabled=true;
  try{await maybeRemember();success(authorizedMaster);}
  catch{feedback('offer-status','No pudimos reconocer este navegador. Desmarca la opción para continuar.');}
  finally{busy=false;el('btn-skip').disabled=false;el('btn-enroll').disabled=false;}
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
  await refreshKeys();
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
el('master-device-toggle').addEventListener('click',async()=>{
 if(busy||!authorizedMaster)return;
 busy=true;el('master-device-toggle').disabled=true;
 try{const token=deviceToken();if(token){await data.masterAppearanceForget(token);storeDevice('');}else await rememberDevice();setMasterDeviceLabel();feedback('settings-feedback',token?'Reconocimiento eliminado.':'Navegador reconocido durante 30 días.');}
 catch{feedback('settings-feedback','No se pudo cambiar el reconocimiento. Intenta de nuevo.');}
 finally{busy=false;el('master-device-toggle').disabled=false;}
});
