import { supabaseConfig } from './data/config.js?v=20270101passkey';
import { createInitialPassword, parseSetup } from './initial-password.js?v=7899700a84';
import { passwordRules, passwordRuleMessage } from './auth.js?v=c3f9de5d18';

let info=parseSetup(location.hash||location.search);
history.replaceState(null,'',location.pathname);
const monitor=document.createElement('script');monitor.src='/app/js/monitor.js?v=48e79bfc35';monitor.dataset.page='signup';document.head.append(monitor);
const el=id=>document.getElementById(id);
const form=el('reset-form'),pass=el('reset-pass'),repeat=el('reset-pass-confirm'),save=form.querySelector('button[type=submit]');
const mascot=window.TemporuMascot, ui=window.TemporuLoginUI;
let setup,verified=false,passwordSaved=false,busy=false;
function title(){document.title='Temporu Negocios · Activa tu cuenta';}
function view(name){document.body.dataset.view='recovery-'+name;title();const h=document.querySelector('.view-recovery-'+name+' h1');if(h){h.tabIndex=-1;h.focus({preventScroll:true});}}
function feedback(message){const n=el('reset-feedback');n.textContent=message;n.classList.toggle('is-visible',!!message);if(message)mascot?.set('error');}
function paint(){const rules=passwordRules(pass.value);el('rule-length').dataset.met=String(rules.length);el('rule-upper').dataset.met=String(rules.upper);return rules;}
function busyState(on){busy=on;save.disabled=on;save.classList.toggle('is-loading',on);save.setAttribute('aria-busy',String(on));}
function fieldError(input,on){input.closest('.field')?.classList.toggle('has-error',on);if(on)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');}
for(const input of [pass,repeat])input.addEventListener('input',()=>{fieldError(input,false);feedback('');paint();mascot?.set(input.type==='text'?'contrasena-visible':'contrasena');});
form.addEventListener('submit',async event=>{
 event.preventDefault();if(busy||!setup)return;
 const secret=pass.value;
 if(!passwordSaved){
  const rules=paint();
  if(!rules.length||!rules.upper){fieldError(pass,true);feedback(passwordRuleMessage(rules));pass.focus();return;}
  if(secret!==repeat.value){fieldError(repeat,true);feedback('Las contraseñas no coinciden.');repeat.focus();return;}
 }
 busyState(true);feedback('');
 try{
  if(!verified){await setup.verify(info);info=null;verified=true;}
  if(!passwordSaved){await setup.update(secret);passwordSaved=true;pass.value=repeat.value='';pass.disabled=repeat.disabled=true;form.querySelectorAll('.toggle-pass').forEach(x=>x.disabled=true);save.querySelector('.lbl').textContent='Terminar activación';}
  await setup.complete();
  verified=false;view('success');mascot?.celebrate();
 }catch(err){
  if(!verified&&err?.message==='El enlace no es válido o expiró.'){info=null;view('invalid');mascot?.set('error');}
  else feedback(passwordSaved?'Tu contraseña ya se guardó. Vuelve a intentar terminar la activación.':'No pudimos guardar tu contraseña. Revisa los requisitos o solicita otro enlace.');
 }finally{busyState(false);}
});
async function run(){
 ui?.transformTo('negocios',{instant:true});mascot?.playIntro();
 if(info.kind==='idle'){view('request');return;}
 if(info.kind==='invalid'){view('invalid');mascot?.set('error');return;}
 try{setup=await createInitialPassword(supabaseConfig,location.origin);}
 catch{info=null;el('invalid-copy').textContent='No pudimos conectar con Temporu. Intenta nuevamente desde esta página.';view('invalid');return;}
 paint();view('reset');busyState(false);
}
window.addEventListener('load',title,{once:true});
run();
