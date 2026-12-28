import {applyProUI} from './pro-ui.js?v=29072ffb88';
import {verifyProFinance} from './pro-mfa.js?v=4839574c00';
const capabilities=[['appointments','Agenda y clientes'],['staff','Profesionales y horarios'],['catalog','Servicios y precios públicos'],['statistics','Estadísticas'],['finance','Importes financieros'],['export','Exportar reportes']];
function el(tag,t){const node=document.createElement(tag);if(t!==undefined)node.textContent=t;return node;}
function action(t,fn){const b=el('button',t);b.type='button';b.className='btn outline';b.onclick=fn;return b;}
function option(select,value,label){const o=el('option',label);o.value=value;select.append(o);}
export function mountProAccess(root,data,brand){
 applyProUI(root,'pro-access');
 let busy=false,editing=null,locations=[];
 const status=el('p');status.setAttribute('role','status');const list=el('div'),invites=el('div'),step=el('div'),form=el('form'),email=el('input'),local=el('select'),seat=el('select');
 email.type='email';email.required=true;email.placeholder='Correo del administrador';email.setAttribute('aria-label','Correo');
 local.setAttribute('aria-label','Rol y sucursal');seat.setAttribute('aria-label','Puesto');
 form.className='pro-form';const field=(text,node)=>{const label=el('label',text);label.className='pro-field';label.append(node);return label;};
 const fields=new Map();form.append(field('Correo',email),field('Rol y sucursal',local),field('Puesto',seat));
 for(const [key,name] of capabilities){const label=el('label'),input=el('input');input.type='checkbox';label.className='pro-check';label.append(input,document.createTextNode(' '+name));fields.set(key,input);form.append(label);}
 const submit=el('button','Crear invitación');submit.type='submit';submit.className='btn primary';
 const exit=action('Cancelar edición',()=>{if(!busy)reset();});exit.hidden=true;form.append(submit,exit);
 root.replaceChildren(el('p','Invita por correo. Los importes financieros se autorizan después de aceptar, con verificación adicional.'),status,list,invites,form,step);
 function seats(){seat.replaceChildren();option(seat,'1','Puesto 1');if(local.value)option(seat,'2','Puesto 2');}
 local.onchange=seats;
 function reset(){editing=null;form.reset();email.readOnly=false;fields.get('finance').disabled=true;submit.textContent='Crear invitación';exit.hidden=true;seats();}
 function edit(row){if(busy)return;editing=row;email.value=row.email;email.readOnly=true;local.value=row.local_id||'';seats();seat.value=String(row.seat);for(const [k,input] of fields)input.checked=row.permissions.includes(k);fields.get('finance').disabled=false;submit.textContent='Guardar permisos';exit.hidden=false;}
 function label(row){return row.local_id?'Administrador · '+(locations.find(l=>l.local_id===row.local_id)?.name||'Sucursal'):'Gerente general';}
 async function mutate(fn,message){if(busy)return;busy=true;try{await fn();await load();status.textContent=message;}catch(e){status.textContent=e.message||'No se confirmó el cambio.';}finally{busy=false;}}
 async function deliver(row){
  if(busy)return;busy=true;
  try{const result=await data.proDeliverInvite(brand,row.id);status.textContent=result.sent?'Correo enviado.':'Correo no enviado. Revisa la configuración o reintenta más tarde.';}
  catch(e){status.textContent=e.message;}finally{busy=false;}
 }
 async function load(){
  const [rows,pending,places]=await Promise.all([data.proListAccess(brand),data.proListInvites(brand),data.proLocations(brand)]);locations=places;
  local.replaceChildren();option(local,'','Gerente general');for(const l of locations)option(local,l.local_id,'Administrador · '+l.name);reset();
  list.replaceChildren(el('h3','Accesos activos'));
  for(const row of rows){
   const card=el('div');card.className='hcard pro-card';card.append(el('b',row.email),el('p',label(row)),el('p',capabilities.filter(([k])=>row.permissions.includes(k)).map(([,v])=>v).join(' · ')||'Sin permisos'),action('Editar',()=>edit(row)),action('Revocar acceso',()=>{
    if(window.confirm('¿Revocar el acceso de esta cuenta?'))mutate(()=>data.proRevokeAccess(brand,row.user_id),'Acceso revocado.');
   }));list.append(card);
  }
  const pendingRows=pending.filter(x=>x.status==='pending');
  if(!rows.length)list.append(el('p',pendingRows.length?'Sin administradores activos; hay invitaciones pendientes.':'Sin administradores asignados.'));
  invites.replaceChildren(el('h3','Invitaciones pendientes'));
  for(const row of pendingRows){
   const card=el('div');card.className='hcard pro-card';card.append(el('b',row.email),el('p',label(row)),el('p','Pendiente de aceptación'),...(Array.isArray(row.permissions)?[el('p',capabilities.filter(([k])=>row.permissions.includes(k)).map(([,v])=>v).join(' · ')||'Sin permisos')]:[]),action('Enviar correo',()=>deliver(row)),action('Copiar liga para cuenta existente',async()=>{
    const url=new URL('/app/',location.origin);url.searchParams.set('proInvite',row.id);
    try{await navigator.clipboard.writeText(url.href);status.textContent='Liga copiada. La persona debe entrar con su correo confirmado.';}catch{status.textContent='No se pudo copiar la liga.';}
   }),action('Revocar invitación',()=>{if(window.confirm('¿Revocar invitación?'))mutate(()=>data.proRevokeInvite(brand,row.id),'Invitación revocada.');}));invites.append(card);
  }
  if(!pendingRows.length)invites.append(el('p','Sin invitaciones pendientes.'));
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true;submit.disabled=true;
  const args={p_brand:brand,p_email:email.value.trim(),p_local:local.value||null,p_seat:Number(seat.value),p_permissions:[...fields].filter(([,x])=>x.checked&&!x.disabled).map(([k])=>k)};
  const wasEditing=!!editing;
  try{
   if(wasEditing){if(args.p_permissions.includes('finance'))await verifyProFinance(step,data.team.mfa);await data.proGrantAccess(args);}
   else await data.proCreateInvite(args);
   await load();status.textContent=wasEditing?'Permisos actualizados.':'Invitación creada. Pulsa Enviar correo.';
  }catch(e){status.textContent=e.message||'No se pudo guardar el acceso.';}finally{busy=false;submit.disabled=false;}
 };
 reset();load().catch(e=>{status.textContent=e.message;submit.disabled=true;});
}
