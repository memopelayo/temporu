import {esc} from '../util.js?v=4eeeb7f0e3';

const btn=(label,attrs='',kind='outline')=>'<button type="button" class="btn '+kind+'" '+attrs+'>'+esc(label)+'</button>';
const status=(root,message)=>{root.innerHTML='<p class="note" role="status">'+esc(message)+'</p>';};
export async function mountCommercialOwner(root,data,bid,expanded=false){
 if(!root||!data.proCommercialPreview)return;
 try{
  const p=await data.proCommercialPreview(bid);
  if(!root.isConnected||p.capacity!=null)return;
  root.innerHTML='<details '+(expanded||p.approved?'open':'')+'><summary>Solicitar cambio a Pro</summary><p class="sub">La agenda, citas y clientes se mantienen. Al activar Pro se revocarán los accesos, invitaciones y propuestas de administrador de Team; después podrás asignar los nuevos permisos. Ningún permiso financiero se transfiere.</p>'
   +'<p>'+Number(p.admin_count)+' administradores · '+Number(p.invite_count)+' invitaciones pendientes · '+Number(p.draft_count)+' propuestas</p>'
   +(p.admins||[]).map(a=>'<p class="helper">'+esc(a.email||'')+(a.suspended?' (suspendido)':'')+'</p>').join('')
   +(p.approved?'<p role="status">Autorización vigente por siete días.</p>'+btn('Retirar autorización','data-pro-withdraw'):
   '<label><input type="checkbox" data-pro-ack> Entiendo y autorizo el retiro de estos accesos al activar Pro.</label>'+btn('Autorizar cambio','data-pro-approve disabled','primary'))+'</details>';
  const ack=root.querySelector('[data-pro-ack]'),approve=root.querySelector('[data-pro-approve]');
  if(ack&&approve)ack.onchange=()=>{approve.disabled=!ack.checked;};
  root.onclick=async e=>{
   const t=e.target.closest('button');if(!t||t.disabled)return;
   const accept=t.hasAttribute('data-pro-approve');if(!accept&&!t.hasAttribute('data-pro-withdraw'))return;
   if(accept&&!ack?.checked)return;
   t.disabled=true;
   try{await data.proCommercialApprove(bid,p.fingerprint,accept);if(root.isConnected)await mountCommercialOwner(root,data,bid,true);}
   catch(error){if(root.isConnected)status(root,error.message||'No se confirmó el cambio. Recarga.');}
  };
 }catch{if(root.isConnected)root.textContent='';}
}
export async function mountCommercialMaster(root,data,bid,onChanged){
 if(!root)return;
 status(root,'Consultando plan…');
 let p;
 try{p=await data.proCommercialPreview(bid);}catch(error){if(root.isConnected)status(root,error.message||'Gestión Pro no disponible.');return;}
 if(!root.isConnected)return;
 const linked=p.capacity!=null,opts=linked?['renew',...(p.capacity<5&&p.status==='activo'?['capacity']:[]),p.status==='consulta'?'resume':'suspend']:['activate'];
 const labels={activate:'Activar Pro',renew:'Renovar vigencia',capacity:'Agregar capacidad',suspend:'Pausar marca',resume:'Reanudar marca'};
 root.innerHTML='<h3>Gestión comercial Pro</h3><p class="sub">Pago registrado fuera de Temporu. No se realiza ningún cobro.</p><p>Vigencia: '+esc(p.expires||'Sin fecha')+' · '+esc(p.status||'')+'</p>'
  +(linked?'<p>'+Number(p.locations)+' de '+Number(p.capacity)+' sucursales</p>':'<p>'+Number(p.admin_count)+' administradores · '+Number(p.invite_count)+' invitaciones pendientes</p><p role="status">'+(p.approved?'Autorización del dueño vigente.':'Falta autorización del dueño en Configuración.')+'</p>')
  +'<form data-pro-commercial-form><div class="f"><label for="pc-action">Operación</label><select id="pc-action" name="action">'+opts.map(x=>'<option value="'+x+'">'+labels[x]+'</option>').join('')+'</select></div>'
  +'<div class="f"><label for="pc-capacity">Sucursales contratadas</label><select id="pc-capacity" name="capacity">'+[2,3,4,5].map(x=>'<option value="'+x+'" '+(x===(p.capacity||2)?'selected':'')+'>'+x+'</option>').join('')+'</select></div>'
  +'<div class="f"><label for="pc-expires">Fecha de vencimiento</label><input id="pc-expires" type="date" name="expires" value="'+esc(p.expires||'')+'"></div>'
  +'<div class="f"><label for="pc-reference">Referencia administrativa (sin datos bancarios)</label><input id="pc-reference" name="reference" required maxlength="120"></div>'
  +'<label><input type="checkbox" name="confirm" required> Confirmo esta operación comercial.</label><p class="err" role="alert" hidden></p>'
  +'<button type="submit" class="btn primary" '+(!linked&&!p.approved?'disabled':'')+'>Guardar operación</button></form>';
 const form=root.querySelector('form'),action=form.elements.action,capacity=form.elements.capacity,expires=form.elements.expires;
 let request=globalThis.crypto.randomUUID(),previous='';
 function adapt(){
  const a=action.value;
  capacity.disabled=!['activate','capacity'].includes(a);
  expires.disabled=!['activate','renew'].includes(a);
  expires.required=!expires.disabled;
  for(const opt of capacity.options)opt.disabled=a==='capacity'&&Number(opt.value)<=p.capacity;
  if(capacity.disabled)capacity.value=String(p.capacity);
  else if(a==='capacity'&&Number(capacity.value)<=p.capacity)capacity.value=String(Number(p.capacity)+1);
  if(expires.disabled)expires.value=p.expires||'';
 }
 action.onchange=adapt;adapt();
 form.onsubmit=async e=>{
  e.preventDefault();if(!form.reportValidity())return;
  const a=action.value,cap=Number(capacity.value),date=expires.value||null,ref=form.elements.reference.value.trim();
  const payload={p_brand:bid,p_action:a,p_capacity:cap,p_expires:date,p_reference:ref};
  const key=JSON.stringify(payload);if(previous&&previous!==key)request=globalThis.crypto.randomUUID();previous=key;
  const button=form.querySelector('[type=submit]'),err=form.querySelector('[role=alert]');
  button.disabled=true;err.hidden=true;
  try{await data.proCommercialApply({...payload,p_request:request});if(root.isConnected){status(root,'Operación guardada.');await onChanged?.();}}
  catch(error){if(root.isConnected){err.textContent=error.message||'No se confirmó. Revisa antes de repetir.';err.hidden=false;button.disabled=false;}}
 };
}
