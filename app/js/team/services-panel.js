import {esc,money} from '../util.js?v=4eeeb7f0e3';
import {ic,ICONS} from '../icons.js?v=9435651878';
import {getGiro} from '../giros/index.js?v=3251423e05';
import {chooseMembership,effectivePermissions} from './access.js?v=561b849608';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validPrice=v=>Number.isInteger(v)&&v>=0&&v<=2147483647;
const validDuration=v=>Number.isInteger(v)&&v>=1&&v<=480;
const controls=/[\u0000-\u001f\u007f]/;
const canService=(p,ro)=>ro!==true&&p.has('services.manage');
const canPrice=(p,ro)=>ro!==true&&p.has('prices.manage');
export const mayViewServices=p=>p.has('services.manage')||p.has('prices.manage');
export const mayCreateService=(p,ro)=>canService(p,ro)&&canPrice(p,ro);
export function projectService(raw,p){
 if(!raw||!UUID.test(raw.id)||!UUID.test(raw.team_version)||typeof raw.name!=='string'||typeof raw.category!=='string'||typeof raw.note!=='string'||(raw.icon!==null&&typeof raw.icon!=='string')||!validDuration(raw.duration_min)||typeof raw.active!=='boolean')throw Error('Datos del servicio no válidos.');
 const r={id:raw.id,version:raw.team_version,name:raw.name,category:raw.category,duration:raw.duration_min,note:raw.note,icon:raw.icon,active:raw.active};
 if(p.has('prices.manage')&&Object.hasOwn(raw,'price_mxn')){
  if(!validPrice(raw.price_mxn))throw Error('Precio no válido.');
  r.price=raw.price_mxn;
 }
 return r;
}
function integer(value){
 if(typeof value==='number')return value;
 if(typeof value!=='string'||!/^\d+$/.test(value.trim()))return NaN;
 return Number(value.trim());
}
export function validateService(d,bid){
 if(!UUID.test(bid)||d.id&&(!UUID.test(d.id)||!UUID.test(d.version)))throw Error('Servicio no válido.');
 const name=d.name.trim(),category=d.category.trim(),note=d.note.trim(),duration=integer(d.duration),icon=d.icon??null;
 if(!name||name.length>80||category.length>80||note.length>500||[name,category,note].some(s=>controls.test(s))||!validDuration(duration)||icon!==null&&(typeof icon!=='string'||icon.length>80||controls.test(icon)))throw Error('Revisa el nombre, categoría, duración y nota.');
 const initialPrice=d.id?null:integer(d.initialPrice);
 if(!d.id&&!validPrice(initialPrice))throw Error('Escribe un precio entero en MXN, incluido 0 si es gratuito.');
 return {bid,id:d.id||null,expected:d.version||null,name,category,duration,note,icon,initialPrice};
}
export function validatePrice(row,value,bid){
 const price=integer(value);
 if(!UUID.test(bid)||!UUID.test(row.id)||!validPrice(row.price)||!validPrice(price))throw Error('Escribe un precio entero en MXN, incluido 0 si es gratuito.');
 return {bid,id:row.id,expected:row.price,price};
}
const wrap=html=>'<div class="scroll"><div class="pad team-pad">'+html+'</div></div>';
const btn=(label,attrs,kind='outline')=>'<button type="button" class="btn '+kind+'" '+attrs+'>'+esc(label)+'</button>';
const field=(id,label,value,max,extra='')=>'<div class="f"><label for="'+id+'">'+esc(label)+'</label><div class="inp"><input id="'+id+'" value="'+esc(value??'')+'" maxlength="'+max+'" '+extra+'></div></div>';
const categories=g=>g?getGiro(g).categories||[]:[];
const heading=p=>'<div class="eyebrow">Servicios</div><h1 class="h1">'+(p.has('prices.manage')?'Servicios y precios':'Servicios')+'</h1>';
export function renderServices({rows=[],draft=null,mode=null,perms=new Set(),readOnly=null,giroId=null,note=''}){
 const head=heading(perms),msg=note?'<p class="sub" role="status">'+esc(note)+'</p>':'';
 const count=rows.filter(r=>r.active).length,edit=canService(perms,readOnly),price=canPrice(perms,readOnly);
 if(mode==='edit'&&draft&&(draft.id?edit:mayCreateService(perms,readOnly))){
  const cats=categories(giroId);
  return wrap(head+msg+'<div class="form">'+field('tv-name','Nombre',draft.name,80)+field('tv-category','Categoría',draft.category,80,'list="tv-categories"')+'<datalist id="tv-categories">'+cats.map(c=>'<option value="'+esc(c)+'"></option>').join('')+'</datalist>'+field('tv-duration','Duración (minutos)',draft.duration,3,'inputmode="numeric"')+field('tv-note','Nota visible',draft.note,500)+(!draft.id?field('tv-initial-price','Precio inicial (MXN)',draft.initialPrice,10,'inputmode="numeric"'):'')+'</div>'+btn('Guardar','data-tv-save','primary')+btn('Cancelar','data-tv-list'));
 }
 if(mode==='price'&&draft&&price&&validPrice(draft.price)){
  return wrap(head+msg+'<div class="hcard"><div class="hh">'+esc(draft.name)+'</div><p class="sub">Precio actual: '+money(draft.price)+' MXN</p>'+field('tv-price','Nuevo precio (MXN)',draft.value,10,'inputmode="numeric"')+'<p class="helper">El nuevo precio se aplica a las nuevas reservaciones. No modifica el importe de citas existentes.</p>'+btn('Guardar precio','data-tv-price-save','primary')+btn('Cancelar','data-tv-list')+'</div>');
 }
 if(mode==='toggle'&&draft&&edit&&(!draft.active||count>1)){
  return wrap(head+msg+'<div class="hcard"><div class="hh">'+esc(draft.active?'Ocultar servicio':'Reactivar servicio')+'</div><p class="sub">'+esc(draft.name)+'</p><p class="helper">'+(draft.active?'Dejará de ofrecerse para nuevas citas. Las citas anteriores y ya reservadas se conservan.':'Volverá a ofrecerse para nuevas citas.')+'</p>'+btn('Confirmar','data-tv-toggle-save','primary')+btn('Cancelar','data-tv-list')+'</div>');
 }
 const groups=new Map();
 for(const r of rows){const k=r.category||'General';if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
 return wrap(head+msg+(readOnly===true?'<p class="note">Modo consulta: no se permiten cambios.</p>':readOnly===null?'<p class="helper">El plan se verifica al guardar.</p>':'')+
 (mayCreateService(perms,readOnly)?btn('Agregar servicio','data-tv-new','primary'):edit?'<p class="helper">Crear un servicio requiere también permiso de precios.</p>':'')+
 (rows.length?[...groups].map(([k,items])=>'<div class="sec"><h3>'+esc(k)+'</h3></div><div class="list">'+items.map(r=>'<div class="row"><span class="ibox">'+ic(r.icon&&Object.hasOwn(ICONS,r.icon)?r.icon:'tag',18)+'</span><span class="t"><span class="n">'+esc(r.name)+(r.active?'':' · oculto')+'</span><span class="d">'+r.duration+' min'+(r.note?' · '+esc(r.note):'')+'</span></span>'+(perms.has('prices.manage')&&validPrice(r.price)?'<span class="p">'+money(r.price)+'</span>':'')+'</div><div class="btn-row">'+(edit?btn('Editar','data-tv-edit="'+r.id+'"','outline sm'):'')+(price&&validPrice(r.price)?btn('Cambiar precio','data-tv-price="'+r.id+'"','outline sm'):'')+(edit&&(!r.active||count>1)?btn(r.active?'Ocultar':'Reactivar','data-tv-toggle="'+r.id+'"','outline sm'):'')+'</div>').join('')+'</div>').join(''):'<div class="empty">Todavía no hay servicios.</div>')+
 btn('Actualizar','data-tv-refresh')+btn('Volver','data-tv-back','ghost'));
}
export function mountServiceManager({root,data,member,userId,readOnly=null,giroId=null,onBack}){
 const controller=new AbortController(),signal=controller.signal;
 let rows=[],perms=new Set(),draft=null,mode=null,note='',busy=false,closed=false;
 const show=()=>{if(!closed)root.innerHTML=renderServices({rows,perms,draft,mode,readOnly,giroId,note});};
 const clear=()=>{rows=[];perms=new Set();draft=null;mode=null;};
 const leave=()=>{closed=true;clear();controller.abort();onBack();};
 async function authorize(){
  if(chooseMembership(await data.team.businesses(),member.id).kind!=='admin')throw Error('access');
  const p=effectivePermissions(await data.team.permissions(member.id,userId));
  if(!mayViewServices(p))throw Error('access');return p;
 }
 async function load(message=''){
  busy=true;clear();root.innerHTML=wrap('<h1 class="h1">Consultando servicios…</h1>');
  try{
   const p=await authorize(),raw=await data.team.services(member.id);
   if(!Array.isArray(raw))throw Error('data');
   if(closed)return;
   const projected=raw.map(r=>projectService(r,p));
   if(new Set(projected.map(r=>r.id)).size!==projected.length)throw Error('data');
   rows=projected;perms=p;note=message;show();
  }catch{clear();if(!closed)root.innerHTML=wrap('<h1 class="h1">No se pudieron consultar los servicios o tu acceso cambió.</h1>'+btn('Volver','data-tv-back','ghost'));}
  finally{busy=false;}
 }
 async function write(action,payload){
  busy=true;clear();root.innerHTML=wrap('<h1 class="h1">Guardando…</h1>');
  let message;
  try{
   const p=await authorize();
   if(action==='price'?!canPrice(p,readOnly):action==='save'&&!payload.id?!mayCreateService(p,readOnly):!canService(p,readOnly))throw Error('No tienes permiso para esta acción.');
   if(action==='price'){
    if(await data.team.setPrice(payload)!==null)throw Error('response');message='Precio actualizado.';
   }else{
    const r=await (action==='save'?data.team.saveService(payload):data.team.serviceActive(payload));
    if(!r||!UUID.test(r.id)||!UUID.test(r.team_version)||typeof r.active!=='boolean'||(payload.id&&r.id!==payload.id)||(action==='save'?r.name!==payload.name:r.active!==payload.active))throw Error('response');
    message=action==='save'?'Servicio guardado.':payload.active?'Servicio reactivado.':'Servicio oculto.';
   }
  }catch(err){
   const safe=['El negocio está en modo consulta.','El servicio cambió o no está disponible.','No tienes permiso para esta acción.','No tienes permiso para cambiar precios.','Conserva al menos un servicio activo.'];
   if(err?.message===safe[0])readOnly=true;
   message=safe.includes(err?.message)?err.message:'No se confirmó el cambio. Actualiza y revisa los servicios antes de repetir.';
  }finally{if(!closed)await load(message);else busy=false;}
 }
 root.addEventListener('click',async e=>{
  if(closed||busy)return;const t=e.target.closest('button');if(!t||t.disabled)return;
  if(t.hasAttribute('data-tv-back')){leave();return;}
  if(t.hasAttribute('data-tv-refresh')||t.hasAttribute('data-tv-list')){await load();return;}
  if(t.hasAttribute('data-tv-new')&&mayCreateService(perms,readOnly)){draft={name:'',category:categories(giroId)[0]||'',duration:45,note:'',icon:'sparkle',initialPrice:''};mode='edit';note='';show();return;}
  const r=rows.find(x=>x.id===(t.dataset.tvEdit||t.dataset.tvPrice||t.dataset.tvToggle));
  if(r&&t.dataset.tvEdit&&canService(perms,readOnly)){draft={...r};delete draft.price;mode='edit';note='';show();return;}
  if(r&&t.dataset.tvPrice&&canPrice(perms,readOnly)&&validPrice(r.price)){draft={...r,value:String(r.price)};mode='price';note='';show();return;}
  if(r&&t.dataset.tvToggle&&canService(perms,readOnly)&&(!r.active||rows.filter(x=>x.active).length>1)){draft={...r};mode='toggle';note='';show();return;}
  if(t.hasAttribute('data-tv-save')&&mode==='edit'&&draft&&(draft.id?canService(perms,readOnly):mayCreateService(perms,readOnly))){
   draft={...draft,name:root.querySelector('#tv-name').value,category:root.querySelector('#tv-category').value,duration:root.querySelector('#tv-duration').value,note:root.querySelector('#tv-note').value};
   if(!draft.id)draft.initialPrice=root.querySelector('#tv-initial-price').value;
   let payload;try{payload=validateService(draft,member.id);}catch(err){note=err.message;show();return;}
   await write('save',payload);return;
  }
  if(t.hasAttribute('data-tv-price-save')&&mode==='price'&&draft&&canPrice(perms,readOnly)){
   draft.value=root.querySelector('#tv-price').value;
   let payload;try{payload=validatePrice(draft,draft.value,member.id);}catch(err){note=err.message;show();return;}
   if(payload.expected===payload.price){await load('El precio no cambió.');return;}
   await write('price',payload);return;
  }
  if(t.hasAttribute('data-tv-toggle-save')&&mode==='toggle'&&draft&&canService(perms,readOnly)&&(!draft.active||rows.filter(x=>x.active).length>1)){
   await write('toggle',{bid:member.id,id:draft.id,expected:draft.version,active:!draft.active});
  }
 },{signal});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy&&!closed)load();},{signal});
 load();
}
