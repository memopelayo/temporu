// Owner-only Pro assignments. Backend checks owner, scope, seat and MFA.
const capabilities=[['appointments','Agenda y clientes'],['staff','Profesionales y horarios'],['catalog','Servicios y precios públicos'],['statistics','Estadísticas'],['finance','Importes financieros'],['export','Exportar reportes']];
function el(tag,t){const node=document.createElement(tag);if(t!==undefined)node.textContent=t;return node;}
function action(t,fn){const b=el('button',t);b.type='button';b.className='btn outline';b.onclick=fn;return b;}
function option(select,value,label){const o=el('option',label);o.value=value;select.append(o);}
export function mountProAccess(root,data,brand){
 let busy=false;
 const status=el('p');status.setAttribute('role','status');
 const list=el('div'),form=el('form'),email=el('input'),local=el('select'),seat=el('select');
 email.type='email';email.required=true;email.placeholder='Correo de la cuenta confirmada';
 email.setAttribute('aria-label','Correo');local.setAttribute('aria-label','Rol y sucursal');seat.setAttribute('aria-label','Puesto');
 const fields=new Map();
 form.append(email,local,seat);
 for(const [key,name] of capabilities){const label=el('label'),input=el('input');input.type='checkbox';label.append(input,document.createTextNode(' '+name));fields.set(key,input);form.append(label,el('div'));}
 const submit=el('button','Guardar acceso');submit.type='submit';submit.className='btn primary';form.append(submit);
 root.replaceChildren(el('p','La persona debe tener una cuenta confirmada. El acceso financiero requiere verificación adicional.'),status,list,form);
 let rows=[],locations=[];
 function seats(){seat.replaceChildren();option(seat,'1','Puesto 1');if(local.value)option(seat,'2','Puesto 2');}
 local.onchange=seats;
 function edit(row){email.value=row.email;local.value=row.local_id||'';seats();seat.value=String(row.seat);for(const [k,input] of fields)input.checked=row.permissions.includes(k);}
 async function load(){
  [rows,locations]=await Promise.all([data.proListAccess(brand),data.proLocations(brand)]);
  local.replaceChildren();option(local,'','Gerente general');for(const l of locations)option(local,l.local_id,'Administrador · '+l.name);seats();
  list.replaceChildren();
  for(const row of rows){
   const card=el('div');card.className='hcard';const name=locations.find(l=>l.local_id===row.local_id)?.name;
   card.append(el('b',row.email),el('p',row.local_id?'Administrador · '+(name||'Sucursal'):'Gerente general'),el('p',capabilities.filter(([k])=>row.permissions.includes(k)).map(([,v])=>v).join(' · ')||'Sin permisos'),action('Editar',()=>edit(row)),action('Revocar acceso',async()=>{
    if(busy||!window.confirm('¿Revocar el acceso de esta cuenta?'))return;
    busy=true;try{await data.proRevokeAccess(brand,row.user_id);await load();status.textContent='Acceso revocado.';}catch(e){status.textContent=e.message;}finally{busy=false;}
   }));list.append(card);
  }
  if(!rows.length)list.append(el('p','Sin administradores asignados.'));
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true;submit.disabled=true;
  try{
   await data.proGrantAccess({p_brand:brand,p_email:email.value.trim(),p_local:local.value||null,p_seat:Number(seat.value),p_permissions:[...fields].filter(([,x])=>x.checked).map(([k])=>k)});
   form.reset();await load();status.textContent='Acceso actualizado.';
  }catch(e){status.textContent=e.message||'No se pudo guardar el acceso.';}finally{busy=false;submit.disabled=false;}
 };
 load().catch(e=>{status.textContent=e.message;submit.disabled=true;});
}
