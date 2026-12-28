import {esc} from '../util.js?v=4eeeb7f0e3';
import {chooseMembership,effectivePermissions} from './access.js?v=561b849608';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function projectContact(raw){
 if(!raw||!UUID.test(raw.id)||!UUID.test(raw.team_version)||typeof raw.name!=='string'||typeof raw.whatsapp!=='string'||(raw.freq_weeks!==null&&!Number.isInteger(raw.freq_weeks)))throw Error('Datos de cliente no válidos.');
 return {id:raw.id,version:raw.team_version,name:raw.name,phone:raw.whatsapp,freq:raw.freq_weeks};
}
export function validateContact(d,bid){
 if(!UUID.test(bid)||d.id&&(!UUID.test(d.id)||!UUID.test(d.version)))throw Error('Cliente no válido.');
 const name=d.name.trim(),phone=d.phone.trim(),freq=d.freq===''||d.freq===null?null:Number(d.freq);
 if(!name||name.length>80||/[\u0000-\u001f\u007f]/.test(name))throw Error('Escribe un nombre válido.');
 if(phone&&!/^\d{10}$/.test(phone))throw Error('Escribe los diez dígitos de WhatsApp.');
 if(freq!==null&&(!Number.isInteger(freq)||freq<1||freq>52))throw Error('Revisa la frecuencia de 1 a 52 semanas.');
 return {bid,id:d.id||null,expected:d.version||null,name,phone,freq};
}
const wrap=html=>'<div class="scroll"><div class="pad team-pad">'+html+'</div></div>';
const btn=(text,attr,kind='outline')=>'<button type="button" class="btn '+kind+'" '+attr+'>'+esc(text)+'</button>';
const input=(id,label,value,type='text',extra='')=>'<div class="f"><label for="'+id+'">'+esc(label)+'</label><div class="inp"><input id="'+id+'" type="'+type+'" value="'+esc(value??'')+'" '+extra+'></div></div>';
export function renderContacts({rows=[],draft=null,readOnly=null,previous=false,note='',query=''}){
 const header='<div class="eyebrow">Clientes</div><h1 class="h1">Cartera de clientes</h1>';
 const msg=note?'<p class="sub" role="status">'+esc(note)+'</p>':'';
 if(draft)return wrap(header+msg+'<div class="form">'+input('tc-name','Nombre',draft.name,'text','maxlength="80" autocomplete="off"')+input('tc-phone','WhatsApp (opcional)',draft.phone,'tel','maxlength="10" inputmode="numeric" autocomplete="off"')+input('tc-freq','Frecuencia en semanas (opcional)',draft.freq,'number','min="1" max="52" step="1"')+'</div><p class="helper">Los cambios no modifican las citas históricas.</p>'+btn('Guardar','data-tc-save','primary')+btn('Cancelar','data-tc-list'));
 const filtered=rows.filter(c=>c.name.toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es'))||c.phone.includes(query));
 return wrap(header+msg+(readOnly===true?'<p class="note">Modo consulta: no puedes editar clientes.</p>':btn('Agregar cliente','data-tc-new','primary')+(readOnly===null?'<p class="helper">La edición requiere un plan activo; se verifica al guardar.</p>':''))+
 '<div class="form">'+input('tc-search','Buscar en esta página',query,'search','autocomplete="off"')+btn('Buscar','data-tc-search','outline sm')+'</div>'+
 (filtered.length?filtered.map(c=>'<div class="row"><span class="t"><span class="n">'+esc(c.name)+'</span><span class="d">'+esc(c.phone||'Sin WhatsApp')+(c.freq?' · Cada '+esc(c.freq)+' semanas':'')+'</span></span>'+(readOnly===true?'':btn('Editar','data-tc-edit="'+esc(c.id)+'"','outline sm'))+'</div>').join(''):'<div class="empty">Sin clientes en esta página.</div>')+
 (previous?btn('Página anterior','data-tc-prev'):'')+(rows.length===50?btn('Siguiente página','data-tc-next'):'')+btn('Actualizar','data-tc-refresh')+btn('Volver','data-tc-back','ghost'));
}
export function mountClientManager({root,data,member,userId,readOnly=null,onBack}){
 const controller=new AbortController(),signal=controller.signal;
 let rows=[],draft=null,cursors=[null],query='',note='',busy=false,closed=false;
 const active=()=>!closed;
 const leave=()=>{closed=true;rows=[];draft=null;controller.abort();onBack();};
 const render=()=>{if(active())root.innerHTML=renderContacts({rows,draft,readOnly,previous:cursors.length>1,note,query});};
 async function authorize(){
  const access=chooseMembership(await data.team.businesses(),member.id);
  if(access.kind!=='admin')throw Error('access');
  const p=effectivePermissions(await data.team.permissions(member.id,userId));
  if(!p.has('clients.manage'))throw Error('access');
 }
 async function load(next=cursors,message=''){
  busy=true;rows=[];draft=null;query='';root.innerHTML=wrap('<h1 class="h1">Consultando clientes…</h1>');
  try{
   await authorize();const raw=await data.team.clients(member.id,next.at(-1),50);
   if(!Array.isArray(raw)||raw.length>50)throw Error('data');
   if(!active())return;
   rows=raw.map(projectContact);cursors=next;note=message;
   if(new Set(rows.map(c=>c.id)).size!==rows.length)throw Error('data');
   render();
  }catch{rows=[];draft=null;if(active())root.innerHTML=wrap('<h1 class="h1">No se pudo consultar clientes o tu acceso cambió.</h1>'+btn('Volver','data-tc-back','ghost'));}
  finally{busy=false;}
 }
 async function save(){
  if(!draft||busy||readOnly===true)return;
  const d={...draft,name:root.querySelector('#tc-name').value,phone:root.querySelector('#tc-phone').value,freq:root.querySelector('#tc-freq').value};
  draft=d;let payload;
  try{payload=validateContact(d,member.id);}catch(err){note=err.message;render();return;}
  busy=true;rows=[];draft=null;root.innerHTML=wrap('<h1 class="h1">Guardando…</h1>');
  let message;
  try{
   await authorize();const result=projectContact(await data.team.saveClient(payload));
   if(payload.id&&result.id!==payload.id||result.name!==payload.name||result.phone!==payload.phone||result.freq!==payload.freq)throw Error('response');
   message='Cliente guardado.';
  }catch(err){
   const allowed=['El negocio está en modo consulta.','El cliente cambió o no está disponible.','Ya existe un cliente con ese WhatsApp.','No tienes permiso para esta acción.'];
   if(err?.message==='El negocio está en modo consulta.')readOnly=true;
   message=allowed.includes(err?.message)?err.message:'No se confirmó el guardado. Revisa la cartera antes de repetir.';
  }
  finally{if(active())await load([null],message);else busy=false;}
 }
 root.addEventListener('click',async e=>{
  if(!active()||busy)return;const t=e.target.closest('button');if(!t)return;
  if(t.hasAttribute('data-tc-back')){leave();return;}
  if(t.hasAttribute('data-tc-search')&&!draft){query=root.querySelector('#tc-search').value.trim();render();return;}
  if(t.hasAttribute('data-tc-refresh')||t.hasAttribute('data-tc-list')){await load();return;}
  if(t.hasAttribute('data-tc-prev')&&cursors.length>1){await load(cursors.slice(0,-1));return;}
  if(t.hasAttribute('data-tc-next')&&rows.length===50){await load([...cursors,rows.at(-1).id]);return;}
  if(t.hasAttribute('data-tc-new')&&readOnly!==true){draft={name:'',phone:'',freq:''};note='';render();return;}
  const found=rows.find(c=>c.id===t.dataset.tcEdit);
  if(found&&readOnly!==true){draft={...found};note='';render();return;}
  if(t.hasAttribute('data-tc-save'))await save();
 },{signal});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy&&active())load();},{signal});
 load();
}
