import { supabaseConfig } from './data/config.js?v=20270101passkey';
import { createRecovery, recoveryPageLocation } from './password-recovery.js?v=20270101welcome';
import { passwordRules, passwordRuleMessage } from './auth.js?v=c3f9de5d18';

const page = recoveryPageLocation(location.hash, location.search);
let info = page.info;
const preferenceKey = 'temporu-recovery-division-v1';
function savedBrand(){
  try {
    const preference=JSON.parse(localStorage.getItem(preferenceKey)||'null');
    return preference?.brand==='salud' && preference.until>Date.now() ? 'salud':'negocios';
  } catch { return 'negocios'; }
}
const brand=page.brand || (info.kind==='request' ? 'negocios' : savedBrand());
function saveBrand(){try{localStorage.setItem(preferenceKey,JSON.stringify({brand,until:Date.now()+60*60*1000}));}catch{}}
// Remove bearer credentials and OTPs from the address immediately; never persist them.
history.replaceState(null,'',location.pathname+(brand==='salud'?'?brand=salud':''));
// Load existing monitoring only after the recovery credential has been removed from the URL.
const monitor=document.createElement('script');monitor.src='/app/js/monitor.js?v=48e79bfc35';monitor.dataset.page='signup';document.head.append(monitor);
const el=id=>document.getElementById(id);
const ui=window.TemporuLoginUI;
const mascot=window.TemporuMascot;
const req=el('recovery-form'), reset=el('reset-form');
const email=el('recovery-email'), pass=el('reset-pass'), repeat=el('reset-pass-confirm');
let recovery, verified=false, busy=false, master=false, revision=0, timer, matched='';
const query=brand==='salud'?'?brand=salud':'';
for(const a of document.querySelectorAll('[data-recovery-back]'))a.href='/app/login/'+query;
for(const a of document.querySelectorAll('[data-recovery-new]'))a.href='/alta/recuperar.html'+query;
function title(){document.title='Temporu '+(document.body.dataset.brand==='master'?'Master':brand==='salud'?'Salud':'Negocios')+' · Recuperar contraseña';}
document.body.dataset.brand=brand;
function identity(next){ui?.transformTo(next,{instant:true,at:'pre-password',reason:'recovery'});title();}
function view(next,focus=true){
  document.body.dataset.view='recovery-'+next;
  title();
  if(focus){
    const panel=document.querySelector('.view-recovery-'+next);
    const heading=panel?.querySelector('h1');
    if(heading){heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});}
  }
}
function feedback(id,message){
  const n=el(id);n.textContent=message;n.classList.toggle('is-visible',!!message);
  if(message)mascot?.set('error');
}
function state(form,on){
  busy=on;
  const btn=form.querySelector('button[type=submit]');
  btn.disabled=on;btn.classList.toggle('is-loading',on);btn.setAttribute('aria-busy',String(on));
}
function errorField(input,on){
  input.closest('.field')?.classList.toggle('has-error',on);
  if(on)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
}
function invalid(message){
  if(message)el('invalid-copy').textContent=message;
  info=null;pass.value='';repeat.value='';view('invalid');mascot?.set('error');
}
function paintRules(){
  const rules=passwordRules(pass.value);
  el('rule-length').dataset.met=String(rules.length);
  el('rule-upper').dataset.met=String(rules.upper);
  return rules;
}
function deviceToken(){try{return localStorage.getItem('temporu-master-appearance-v1')||'';}catch{return '';}}
function scheduleAppearance(){
  const current=++revision;clearTimeout(timer);
  const value=email.value.trim().toLowerCase();
  if(matched&&matched!==value){matched='';identity(brand);}
  const token=deviceToken();
  if(!recovery||busy||!token||!email.validity.valid||!value)return;
  timer=setTimeout(async()=>{
    const recognized=await recovery.recognizeAppearance(token,value);
    if(current!==revision||busy||email.value.trim().toLowerCase()!==value)return;
    if(recognized){matched=value;identity('master');}
    else if(matched){matched='';identity(brand);}
  },250);
}
email.addEventListener('input',()=>{errorField(email,false);feedback('request-feedback','');mascot?.set('correo');scheduleAppearance();});
for(const input of [pass,repeat])input.addEventListener('input',()=>{
  errorField(input,false);feedback('reset-feedback','');paintRules();
  mascot?.set(input.type==='text'?'contrasena-visible':'contrasena');
});
req.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||!recovery)return;
  const value=email.value.trim();
  if(!value||!email.validity.valid){errorField(email,true);feedback('request-feedback','Escribe un correo electrónico válido.');email.focus();return;}
  ++revision;clearTimeout(timer);feedback('request-feedback','');state(req,true);
  try{
    await recovery.request(value);
    saveBrand();email.value='';view('sent');mascot?.celebrate();
  }catch{feedback('request-feedback','No pudimos enviar la solicitud. Intenta más tarde.');}
  finally{state(req,false);}
});
reset.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||!recovery)return;
  const secret=pass.value;
  const rules=paintRules();
  if(!rules.length||!rules.upper){errorField(pass,true);feedback('reset-feedback',passwordRuleMessage(rules));pass.focus();return;}
  if(secret!==repeat.value){errorField(repeat,true);feedback('reset-feedback','Las contraseñas no coinciden.');repeat.focus();return;}
  feedback('reset-feedback','');state(reset,true);
  try{
    if(!verified){
      await recovery.verify(info);
      info=null;verified=true;
      master=await recovery.verifiedMaster();
      if(master){identity('master');for(const a of document.querySelectorAll('[data-recovery-back]'))a.href='/app/login/?return=%2Falta%2F';}
    }
    await recovery.update(secret);
    const activation=await recovery.completeAlta();
    await recovery.finish();
    verified=false;pass.value='';repeat.value='';
    if(activation?.activated){el('t-rec-success').replaceChildren(document.createTextNode('¡Te damos la'),document.createElement('br'),document.createTextNode('bienvenida!'));document.querySelector('.view-recovery-success .lead').textContent='Tu acceso personal está listo. Entra cuando tu agenda haya sido configurada.';}
    view('success');mascot?.celebrate();
  }catch(err){
    if(!verified && err?.message==='El enlace no es válido o expiró.')invalid('El enlace no es válido o expiró. Solicita otro para continuar.');
    else feedback('reset-feedback',verified?'No se pudo cambiar la contraseña. Revisa los requisitos o solicita otro enlace.':'No pudimos verificar el enlace. Revisa la conexión e inténtalo de nuevo.');
  }finally{state(reset,false);}
});

async function run(){
  // The shared UI initializes at DOMContentLoaded, preserving the approved mascot behavior.
  if(document.readyState==='loading')await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  identity(brand);mascot?.playIntro();
  if(info.kind==='invalid'){invalid();return;}
  try{recovery=await createRecovery(supabaseConfig,location.origin);}
  catch{info=null;invalid('No pudimos conectar con Temporu. Intenta nuevamente desde esta página.');return;}
  if(info.kind==='request'){view('request',false);state(req,false);}
  else{view('reset',false);paintRules();state(reset,false);}
}
window.addEventListener('load',title,{once:true});
run();
