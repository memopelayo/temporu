import {applyProUI} from './pro-ui.js?v=ecd1a0a3a3';
import {passwordRules,passwordRuleMessage} from '../auth.js?v=c3f9de5d18';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function readProInviteLink(href){
 const url=new URL(href),id=url.searchParams.get('proInvite'),raw=new URLSearchParams(url.hash.slice(1)).get('proToken');
 return {id:uuid.test(id||'')?id:null,hash:uuid.test(id||'')&&/^[A-Za-z0-9_-]{30,256}$/.test(raw||'')?raw:null};
}
function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;}
function btn(text,fn,cls='btn outline'){const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;}
function shell(root,title){const pad=el('div',undefined,'pad pro-entry pro-invite');applyProUI(pad);pad.append(el('h1',title,'h1'));root.replaceChildren(pad);return pad;}
function route(brand){const url=new URL(location.href);url.hash='';url.search='';if(brand)url.searchParams.set('pro',brand);else url.searchParams.set('proSkipInvites','1');location.replace(url.href);}
export function mountProInvites(root,data,rows,requested){
 const pad=shell(root,'Invitaciones a Temporu Pro'),status=el('p','','sub');
 status.setAttribute('role','status');pad.append(status);
 const list=rows.filter(r=>!requested||r.id===requested);
 if(!list.length)pad.append(el('p','No hay una invitación disponible para esta cuenta. Comprueba el correo o pide un enlace nuevo.','sub'));
 let busy=false;
 for(const r of list){
  const card=el('div',undefined,'hcard pro-card');card.append(el('h2',r.brand_name,'h2'),el('p',r.role_name==='general_manager'?'Gerencia general':'Administración · '+r.local_name,'sub'));
  const accept=btn('Aceptar invitación',async()=>{
   if(busy)return;busy=true;accept.disabled=true;
   try{const id=await data.proAcceptInvite(r.id);route(id);}catch(e){status.textContent=e.message||'No se confirmó la invitación.';busy=false;accept.disabled=false;}
  },'btn primary');card.append(accept);pad.append(card);
 }
 pad.append(btn('Ir a mi agenda',()=>route()),btn('Cambiar de cuenta',async()=>{try{await data.signOut();location.reload();}catch(e){status.textContent=e.message;}}));
}
export async function mountProTokenSetup(root,data,link){
 const pad=shell(root,'Confirma tu invitación'),status=el('p','','sub');status.setAttribute('role','status');
 pad.append(el('p','Abre tu acceso con este enlace y configura una contraseña. Esto cambiará la cuenta activa en este navegador.','sub'),status);
 let user=null;
 const launch=btn('Confirmar correo',async()=>{
  launch.disabled=true;
  status.textContent='';
  try{
   if(!user){user=await data.proVerifyInviteToken(link.hash);link.hash=null;}
   const available=await data.proMyInvites();if(!available.some(x=>x.id===link.id)){status.textContent='La invitación ya no está disponible. Pide un enlace nuevo o vuelve a tu agenda.';launch.remove();return;}
  }catch(e){status.textContent=e.message||'No se pudo comprobar la invitación.';if(user)launch.textContent='Reintentar consulta';launch.disabled=false;return;}
  launch.remove();
  const form=el('form',undefined,'pro-form'),first=el('input'),second=el('input');
  first.type=second.type='password';first.autocomplete=second.autocomplete='new-password';
  first.required=second.required=true;first.minLength=second.minLength=8;first.maxLength=second.maxLength=72;
  first.placeholder='Tu contraseña';second.placeholder='Repite tu contraseña';
  first.setAttribute('aria-label','Tu contraseña');second.setAttribute('aria-label','Repite tu contraseña');
  const save=el('button','Guardar contraseña','btn primary');save.type='submit';
  form.append(el('p','Al menos 8 caracteres y una mayúscula.','sub'),first,second,save);pad.append(form);
  let passwordSaved=false;
  form.onsubmit=async e=>{
   e.preventDefault();if(save.disabled)return;
   if(!passwordSaved){
    const rules=passwordRules(first.value);
    if(!rules.length||!rules.upper){status.textContent=passwordRuleMessage(rules);return;}
    if(first.value!==second.value){status.textContent='Las contraseñas no coinciden.';return;}
   }
   status.textContent='';save.disabled=true;
   try{
    if(!passwordSaved){await data.proSetInvitePassword(user.id,first.value);passwordSaved=true;first.value=second.value='';first.disabled=second.disabled=true;save.textContent='Reintentar consulta';}
    mountProInvites(root,data,await data.proMyInvites(),link.id);
   }catch(err){status.textContent=err.message||'No se pudo continuar.';save.disabled=false;}
  };
 },'btn primary');
 pad.append(launch,btn('Ir a mi agenda',()=>route()),btn('Cambiar de cuenta',async()=>{try{await data.signOut();route();}catch(e){status.textContent=e.message||'No se pudo cerrar sesión.';}}));
}
