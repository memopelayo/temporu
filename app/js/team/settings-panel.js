import {esc,initials} from '../util.js?v=4eeeb7f0e3';
import {getGiro} from '../giros/index.js?v=3251423e05';
import {colorPickerHtml,syncColorPicker} from '../bits.js?v=36e1dcddff';
import {parseMapsLink} from '../place.js?v=e7912d51dc';
import {chooseMembership,effectivePermissions} from './access.js?v=561b849608';
import {knownLogoPath,prepareLogo} from './brand-media.js?v=7adf3f81ea';
import {mountBusinessMedia} from './business-media.js?v=20261229a1';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const stamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const pair=(lat,lng)=>lat===null&&lng===null||Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lng)&&Math.abs(lng)<=180;
const can=(p,key,ro)=>ro!==true&&p.has(key);
const ctl=/[\u0000-\u001f\u007f]/;
export const mayViewSettings=p=>p.has('business.profile')||p.has('business.brand');
export function projectSettings(raw,bid,p){
 if(!raw||raw.id!==bid||!UUID.test(bid)||typeof raw.name!=='string'||typeof raw.slug!=='string'||!['barberia','salon','unas'].includes(raw.giro_id)||!stamp(raw.updated_at)||typeof raw.read_only!=='boolean')throw Error('Ajustes no válidos.');
 const record={id:raw.id,name:raw.name,slug:raw.slug,giroId:raw.giro_id,version:raw.updated_at,readOnly:raw.read_only};
 if(p.has('business.profile')){
  if(typeof raw.address!=='string'||typeof raw.whatsapp!=='string'||!pair(raw.lat,raw.lng))throw Error('Perfil no válido.');
  record.profile={address:raw.address,phone:raw.whatsapp,lat:raw.lat,lng:raw.lng};
 }
 if(p.has('business.brand')){
  if(raw.brand_color!==null&&!hex(raw.brand_color)||raw.logo_path!==null&&typeof raw.logo_path!=='string')throw Error('Marca no válida.');
  record.brand={color:raw.brand_color,hasLogo:!!raw.logo_path,path:knownLogoPath(bid,raw.logo_path)?raw.logo_path:null};
 }
 return record;
}
function coordinate(v){
 if(v===null||v===undefined||typeof v==='string'&&!v.trim())return null;
 if(typeof v==='number')return v;
 if(typeof v!=='string'||!/^[-+]?\d+(?:\.\d+)?$/.test(v.trim()))return NaN;
 return Number(v.trim());
}
export function validateProfile(d,bid,expected){
 if(!UUID.test(bid)||!stamp(expected))throw Error('Perfil no válido.');
 const name=d.name.trim(),address=d.address.trim(),phone=d.phone.trim(),lat=coordinate(d.lat),lng=coordinate(d.lng);
 if(!name||name.length>80||address.length>300||[name,address].some(x=>ctl.test(x))||phone&&!/^\d{10}$/.test(phone))throw Error('Revisa el nombre, dirección y WhatsApp de diez dígitos.');
 if(!pair(lat,lng))throw Error('Escribe ambas coordenadas válidas o deja las dos vacías.');
 return {bid,expected,name,address,lat,lng,phone};
}
export function validateBrand(d,bid,expected,path=null){
 if(!UUID.test(bid)||!stamp(expected)||d.color!==null&&!hex(d.color)||!['keep','attach','detach'].includes(d.action))throw Error('Revisa los ajustes de marca.');
 if(d.action==='attach'&&(!knownLogoPath(bid,path)||!path.startsWith(bid+'/team-'))||d.action!=='attach'&&path!==null)throw Error('El logo no está disponible.');
 return {bid,expected,color:d.color,action:d.action,path};
}
const wrap=html=>'<div class="scroll"><div class="pad team-pad">'+html+'</div></div>';
const btn=(label,attrs,kind='outline')=>'<button type="button" class="btn '+kind+'" '+attrs+'>'+esc(label)+'</button>';
const field=(id,label,value,max,extra='')=>'<div class="f"><label for="'+id+'">'+esc(label)+'</label><div class="inp"><input id="'+id+'" value="'+esc(value??'')+'" maxlength="'+max+'" '+extra+'></div></div>';
const mark=(record,url)=>'<div class="mark" style="width:64px;height:64px">'+(url?'<img src="'+esc(url)+'" alt="Logo del negocio">':esc(initials(record.name)))+'</div>';
export function renderSettings({record,perms=new Set(),mode=null,draft=null,logoUrl=null,note='',mediaEnabled=false}){
 if(!record)return wrap('<h1 class="h1">Perfil y marca</h1>');
 const title=perms.has('business.profile')&&perms.has('business.brand')?'Perfil y marca':perms.has('business.profile')?'Perfil comercial':'Identidad visual';
 const head='<div class="eyebrow">Ajustes</div><h1 class="h1">'+title+'</h1>',msg=note?'<p class="sub" role="status">'+esc(note)+'</p>':'';
 if(mode==='profile'&&draft&&can(perms,'business.profile',record.readOnly)){
  return wrap(head+msg+'<div class="form">'+field('tb-name','Nombre del negocio',draft.name,80)+field('tb-phone','WhatsApp del negocio (10 dígitos)',draft.phone,10,'inputmode="tel"')+field('tb-address','Dirección pública',draft.address,300)+
  '<div class="sec"><h3>Ubicación (opcional)</h3></div><p class="helper">Pega una liga larga de Google Maps, usa las coordenadas o la ubicación del teléfono si estás en el establecimiento. Guarda solo la ubicación del negocio. Si cambias la dirección, vuelve a fijar el punto.</p>'+field('tb-map','Liga de Google Maps','',500,'inputmode="url"')+btn('Obtener coordenadas','data-tb-map')+btn('Usar mi ubicación','data-tb-geo')+'<div class="f2">'+field('tb-lat','Latitud',draft.lat,24,'inputmode="decimal"')+field('tb-lng','Longitud',draft.lng,24,'inputmode="decimal"')+'</div>'+btn('Quitar punto','data-tb-clear','ghost')+'</div><p class="helper">El nombre visible no cambia la liga de reservaciones.</p>'+btn('Guardar perfil','data-tb-profile-save','primary')+btn('Cancelar','data-tb-list'));
 }
 if(mode==='brand'&&draft&&can(perms,'business.brand',record.readOnly)){
  const giro=getGiro(record.giroId),use=draft.color!==null,preview=draft.preview|| (draft.action==='detach'?null:logoUrl);
  const color=draft.color||giro.palette.acc;
  return wrap(head+msg+'<div class="sec"><h3>Color y logo</h3></div><div class="logo-row">'+mark(record,preview)+colorPickerHtml('tb-color',color,giro.accentChoices,false)+'</div><label><input id="tb-use-color" type="checkbox" '+(use?'checked':'')+'> Usar color personalizado</label>'+
   '<p class="helper">El color se aplica a la página pública de reservaciones.</p>'+(mediaEnabled?'':'<label class="btn outline filebtn">Elegir logo<input id="tb-file" type="file" accept="image/*"></label>')+
   (draft.action==='attach'?'<p class="sub">Nuevo logo seleccionado. Se sube únicamente al guardar.</p>':'')+(draft.action==='detach'?'<p class="sub">Se quitará el logo de la página al guardar.</p>':'')+
   (!mediaEnabled&&(record.brand.hasLogo||draft.action==='attach')?btn('Quitar logo','data-tb-detach','outline'):'')+
   (!mediaEnabled&&draft.action!=='keep'?btn('Conservar logo original','data-tb-keep','ghost'):'')+
   (mediaEnabled?'':'<p class="helper">La imagen se optimiza automáticamente en el teléfono antes de subirla. El logo es público; no subas imágenes privadas.</p>')+
   btn('Guardar marca','data-tb-brand-save','primary')+btn('Cancelar','data-tb-list'));
 }
 return wrap(head+msg+(record.readOnly?'<p class="note">Modo consulta: no se permiten cambios.</p>':'')+'<div class="hcard"><div class="hh">'+esc(record.name)+'</div></div>'+
  (record.profile&&perms.has('business.profile')?'<div class="sec"><h3>Perfil comercial</h3></div><div class="hcard"><p class="sub">'+esc(record.profile.address||'Sin dirección')+'</p><p class="sub">'+esc(record.profile.phone?'WhatsApp: +52 '+record.profile.phone:'Sin WhatsApp')+'</p><p class="sub">'+(record.profile.lat!==null?'Ubicación configurada':'Sin punto en el mapa')+'</p></div>'+(can(perms,'business.profile',record.readOnly)?btn('Editar perfil','data-tb-profile'):''):'')+
  (record.brand&&perms.has('business.brand')?'<div class="sec"><h3>Color y logo</h3></div><div class="logo-row">'+mark(record,logoUrl)+ '<span class="t">'+(record.brand.color?'<span class="swatch" style="background:'+esc(record.brand.color)+'"></span> Color personalizado':'Color del giro')+'</span></div>'+(!mediaEnabled&&!logoUrl&&record.brand.hasLogo?'<p class="helper">Hay un logo registrado. Puedes conservarlo aunque no se muestre aquí.</p>':'')+(can(perms,'business.brand',record.readOnly)?btn('Editar marca','data-tb-brand'):'')+(mediaEnabled?btn('Logo y foto del local','data-tb-media'):''):'')+
  btn('Actualizar','data-tb-refresh')+btn('Volver','data-tb-back','ghost'));
}
export function mountSettingsManager({root,data,member,userId,onBack,encodeLogo=prepareLogo,newId=()=>globalThis.crypto.randomUUID(),createPreview=blob=>URL.createObjectURL(blob),revokePreview=url=>URL.revokeObjectURL(url),geo=()=>globalThis.navigator?.geolocation}){
 const controller=new AbortController(),signal=controller.signal;
 let record=null,perms=new Set(),mode=null,draft=null,logoUrl=null,note='',busy=false,closed=false,epoch=0,mediaMode=false;
 const dropPreview=()=>{if(draft?.preview)revokePreview(draft.preview);};
 const clear=()=>{epoch++;dropPreview();record=null;perms=new Set();mode=null;draft=null;logoUrl=null;};
 const show=()=>{if(!closed)root.innerHTML=renderSettings({record,perms,mode,draft,logoUrl,note,mediaEnabled:!!data.media});};
 const leave=()=>{closed=true;clear();controller.abort();onBack();};
 async function authorize(key=null){
  if(chooseMembership(await data.team.businesses(),member.id).kind!=='admin')throw Error('access');
  const p=effectivePermissions(await data.team.permissions(member.id,userId));
  if(!mayViewSettings(p)||key&&!p.has(key))throw Error('No tienes permiso para esta acción.');return p;
 }
 async function load(message=''){
  busy=true;clear();root.innerHTML=wrap('<h1 class="h1">Consultando ajustes…</h1>');
  try{
   const p=await authorize(),r=projectSettings(await data.team.settings(member.id),member.id,p);
   if(closed)return;
   record=r;perms=p;logoUrl=r.brand?.path?data.team.logoPublicUrl(member.id,r.brand.path):null;
   if(data.media&&r.brand){try{const slots=await data.media.publicState(member.id);if(slots.logo)logoUrl=slots.logo.version?data.media.publicUrl(member.id,'logo',slots.logo.version):null;}catch{logoUrl=null;}}
   note=message;show();
  }catch{clear();if(!closed)root.innerHTML=wrap('<h1 class="h1">No se pudieron consultar los ajustes o tu acceso cambió.</h1>'+btn('Volver','data-tb-back','ghost'));}
  finally{busy=false;}
 }
 function readProfile(){
  const val=id=>root.querySelector(id).value;
  draft={...draft,name:val('#tb-name'),phone:val('#tb-phone'),address:val('#tb-address'),lat:val('#tb-lat'),lng:val('#tb-lng')};
 }
 function readColor(){draft.color=root.querySelector('#tb-use-color').checked?root.querySelector('#tb-color').value:null;}
 async function write(action,input,blob=null){
  busy=true;clear();root.innerHTML=wrap('<h1 class="h1">Guardando…</h1>');
  let message,uploaded=false;
  try{
   const key=action==='profile'?'business.profile':'business.brand';
   await authorize(key);
   if(action==='profile'){
    const r=await data.team.saveProfile(input);
    if(!r||r.id!==member.id||r.name!==input.name||r.address!==input.address||r.whatsapp!==input.phone||r.lat!==input.lat||r.lng!==input.lng||!stamp(r.updated_at))throw Error('response');
    message='Perfil guardado.';
   }else{
    let payload;
    if(input.action==='attach'){
     const path=await data.team.uploadTeamLogo({bid:member.id,id:newId(),blob});uploaded=true;
     await authorize(key);
     payload=validateBrand(input,member.id,input.expected,path);
    }else payload=validateBrand(input,member.id,input.expected);
    const r=await data.team.saveBrand(payload);
    if(!r||r.id!==member.id||!stamp(r.updated_at)||(r.brand_color||'').toLowerCase()!==(payload.color||'').toLowerCase()||payload.action==='attach'&&r.logo_path!==payload.path||payload.action==='detach'&&r.logo_path!==null)throw Error('response');
    message='Marca guardada.';
   }
  }catch(err){
   const safe=['El negocio está en modo consulta.','No tienes permiso para esta acción.','Los ajustes cambiaron. Recarga.','El archivo no está disponible para este negocio.'];
   message=safe.includes(err?.message)?err.message:'No se confirmó el cambio. Revisa los ajustes antes de repetir.';
   if(uploaded)message+=' La imagen se cargó, pero no se confirmó como logo. No se borrará automáticamente.';
  }finally{if(!closed)await load(message);else busy=false;}
 }
 root.addEventListener('input',e=>{
  if(busy||closed||mode!=='profile'&&mode!=='brand')return;
  if(mode==='profile'){
   if(e.target.id==='tb-address'){
    // A changed address is not silently paired with old coordinates.
    root.querySelector('#tb-lat').value='';root.querySelector('#tb-lng').value='';epoch++;
   }else if(['tb-lat','tb-lng','tb-map'].includes(e.target.id))epoch++;
  }else if(e.target.id==='tb-color'){
   root.querySelector('#tb-use-color').checked=true;syncColorPicker(e.target,getGiro(record.giroId).accentChoices);
  }
 },{signal});
 root.addEventListener('change',async e=>{
  if(data.media||closed||busy||mode!=='brand'||e.target.id!=='tb-file'||!can(perms,'business.brand',record.readOnly))return;
  const file=e.target.files?.[0];if(!file)return;
  readColor();busy=true;note='';show();
  try{
   const blob=await encodeLogo(file);
   if(closed)return;
   const preview=createPreview(blob);dropPreview();draft.blob=blob;draft.preview=preview;draft.action='attach';note='Logo preparado.';
  }catch(err){note='No se pudo preparar el logo. Prueba otra imagen compatible, como JPG o PNG.';}
  finally{busy=false;show();}
 },{signal});
 root.addEventListener('click',async e=>{
  if(closed||busy||mediaMode)return;const t=e.target.closest('button');if(!t||t.disabled)return;
  if(t.hasAttribute('data-tb-back')){leave();return;}
  if(t.hasAttribute('data-tb-refresh')||t.hasAttribute('data-tb-list')){await load();return;}
  if(!record)return;
  if(t.hasAttribute('data-tb-media')&&data.media&&perms.has('business.brand')){mediaMode=true;mountBusinessMedia({root,media:data.media,bid:member.id,legacyLogo:logoUrl,onBack:()=>{mediaMode=false;load();}});return;}
  if(t.hasAttribute('data-tb-profile')&&can(perms,'business.profile',record.readOnly)){mode='profile';draft={...record.profile,name:record.name};note='';show();return;}
  if(t.hasAttribute('data-tb-brand')&&can(perms,'business.brand',record.readOnly)){mode='brand';draft={color:record.brand.color,action:'keep',blob:null,preview:null};note='';show();return;}
  if(mode==='profile'&&can(perms,'business.profile',record.readOnly)){
   if(t.hasAttribute('data-tb-clear')){epoch++;readProfile();draft.lat=null;draft.lng=null;note='Punto retirado. Guarda para aplicar.';show();return;}
   if(t.hasAttribute('data-tb-map')){
    epoch++;const link=root.querySelector('#tb-map').value;readProfile();const coords=parseMapsLink(link);
    if(!coords||coords.short){note='Abre la liga completa en Google Maps y copia la dirección que contiene las coordenadas.';show();return;}
    draft.lat=coords.lat;draft.lng=coords.lng;note='Coordenadas encontradas. Guarda para aplicar.';show();return;
   }
   if(t.hasAttribute('data-tb-geo')){
    const geolocation=geo();if(!geolocation){note='Este dispositivo no comparte ubicación.';readProfile();show();return;}
    const token=++epoch;readProfile();note='Buscando ubicación…';show();
    const still=()=>!closed&&!busy&&mode==='profile'&&token===epoch;
    geolocation.getCurrentPosition(pos=>{
     if(!still())return;readProfile();const {latitude,longitude}=pos.coords;
     if(!pair(latitude,longitude)){note='No se encontró una ubicación válida.';}else{draft.lat=latitude;draft.lng=longitude;note='Ubicación encontrada. Verifica y guarda para aplicar.';}show();
    },()=>{if(still()){readProfile();note='No se pudo obtener la ubicación. Puedes usar la liga o las coordenadas.';show();}},{enableHighAccuracy:true,timeout:8000,maximumAge:0});return;
   }
   if(t.hasAttribute('data-tb-profile-save')){epoch++;readProfile();let p;try{p=validateProfile(draft,member.id,record.version);}catch(err){note=err.message;show();return;}await write('profile',p);return;}
  }
  if(mode==='brand'&&can(perms,'business.brand',record.readOnly)){
   if(!data.media&&(t.hasAttribute('data-tb-detach')||t.hasAttribute('data-tb-keep'))){
    readColor();dropPreview();draft.preview=null;draft.blob=null;draft.action=t.hasAttribute('data-tb-detach')?'detach':'keep';note='';show();return;
   }
   if(t.hasAttribute('data-tb-brand-save')){
    readColor();if(draft.color!==null&&!hex(draft.color)||draft.action==='attach'&&!draft.blob){note='Revisa el logo y color.';show();return;}
    await write('brand',{expected:record.version,color:draft.color,action:draft.action},draft.blob);return;
   }
  }
 },{signal});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy&&!closed&&!mediaMode)load();},{signal});
 load();
}
