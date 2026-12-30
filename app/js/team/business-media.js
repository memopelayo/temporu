import {esc} from '../util.js?v=4eeeb7f0e3';
import {prepareLogo,prepareLocalPhoto} from './brand-media.js?v=7adf3f81ea';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const valid=x=>typeof x==='string'&&UUID.test(x);
const kinds=['logo','local'];
const labels={logo:'Logo del negocio',local:'Foto del local'};
function endpoint(base,fn,bid,kind,version,expected){
 if(!valid(bid)||kind!=null&&!kinds.includes(kind)||version!=null&&!valid(version)||expected!=null&&!valid(expected))throw Error('Imagen no válida.');
 const u=new URL(base.replace(/\/$/,'')+'/functions/v1/'+fn);u.searchParams.set('bid',bid);
 if(kind)u.searchParams.set('kind',kind);if(version)u.searchParams.set('version',version);if(expected)u.searchParams.set('expected',expected);return u.href;
}
export function projectMedia(raw,privateState=false){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Imágenes no disponibles.');
 const slots=privateState?raw.slots:raw;
 if(!slots||typeof slots!=='object'||Array.isArray(slots)||privateState&&typeof raw.writable!=='boolean')throw Error('Imágenes no disponibles.');
 const out={};
 for(const kind of kinds)if(Object.hasOwn(slots,kind)){
  const s=slots[kind];if(!s||s.version!==null&&!valid(s.version)||privateState&&!valid(s.revision))throw Error('Imágenes no disponibles.');
  out[kind]={version:s.version,...(privateState?{revision:s.revision}:{})};
 }
 return privateState?{writable:raw.writable,slots:out}:out;
}
export function createMediaAccess({base,anonKey,ensure,fetcher=fetch}){
 const publicUrl=(bid,kind,version)=>endpoint(base,'business-media-public',bid,kind,version);
 async function request(bid,method,kind,expected,body){
  const c=await ensure(),{data,error}=await c.auth.getSession();
  if(error||!data?.session?.access_token)throw Error('Inicia sesión de nuevo.');
  const r=await fetcher(endpoint(base,'business-media',bid,kind,null,expected),{method,headers:{authorization:'Bearer '+data.session.access_token,apikey:anonKey,...(body?{'content-type':body.type}:{})},body});
  if(!r.ok)throw Error(r.status===429?'Alcanzaste el límite de cambios de imágenes de hoy.':r.status===409?'La imagen cambió. Revisa antes de repetir.':r.status===403?'Ya no tienes permiso para editar imágenes.':'No se confirmó el cambio. Revisa antes de repetir.');
  return r.json();
 }
 return Object.freeze({publicUrl,
  async publicState(bid,signal){const r=await fetcher(publicUrl(bid),{signal});if(!r.ok)throw Error('Imágenes no disponibles.');return projectMedia(await r.json());},
  async state(bid){return projectMedia(await request(bid,'GET'),true);},
  put:(bid,kind,expected,blob)=>request(bid,'PUT',kind,expected,blob),
  remove:(bid,kind,expected)=>request(bid,'DELETE',kind,expected),
 });
}
export async function applyBusinessMedia(state,media,timeoutMs=2500){
 if(!state?.business||!media)return state;
 const b=state.business,controller=new AbortController();let timer;
 try{
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Imágenes no disponibles.'));},timeoutMs);});
  const slots=await Promise.race([media.publicState(b.id,controller.signal),timeout]);
  if(slots.logo)b.logoDataUrl=slots.logo.version?media.publicUrl(b.id,'logo',slots.logo.version):null;
  b.localPhotoUrl=slots.local?.version?media.publicUrl(b.id,'local',slots.local.version):null;
 }catch{b.logoDataUrl=null;b.localPhotoUrl=null;} // never resurrect retired legacy logos on failure
 finally{clearTimeout(timer);}
 return state;
}
export function mountBusinessMedia({root,media,bid,legacyLogo=null,onBack,onChanged=()=>{},encodeLogo=prepareLogo,encodeLocal=prepareLocalPhoto}){
 const controller=new AbortController(),signal=controller.signal;
 let state=null,busy=false,closed=false,note='',draft=null;
 const drop=()=>{if(draft?.preview)URL.revokeObjectURL(draft.preview);draft=null;};
 const alive=()=>!closed&&root.isConnected!==false;
 const show=()=>{
  if(!alive())return;
  const control=(kind,s,url)=>state?.writable?'<label class="btn outline filebtn">Elegir imagen<input type="file" data-media-file="'+kind+'" accept="image/*" '+(busy?'disabled':'')+'></label>'+(url?'<button type="button" class="btn ghost" data-media-remove="'+kind+'" '+(busy?'disabled':'')+'>Quitar imagen</button>':''):'';
  const body=state?kinds.map(kind=>{
   const s=state.slots[kind],url=draft?.kind===kind?draft.preview:s?.version?media.publicUrl(bid,kind,s.version):!s&&kind==='logo'?legacyLogo:null;
   const image=url?'<img class="media-preview'+(kind==='local'?' local':'')+'" src="'+esc(url)+'" alt="'+labels[kind]+'">':'<p class="sub">Sin imagen</p>';
   return '<div class="sec"><h3>'+labels[kind]+'</h3></div><div class="hcard">'+image+control(kind,s,url)+(draft?.kind===kind?'<button type="button" class="btn primary" data-media-save '+(busy?'disabled':'')+'>Guardar imagen</button><button type="button" class="btn ghost" data-media-cancel '+(busy?'disabled':'')+'>Cancelar selección</button>':'')+'</div>';
  }).join(''):'';
  root.innerHTML='<div class="scroll"><div class="pad team-pad"><div class="eyebrow">Marca</div><h1 class="h1">Imágenes del negocio</h1><p class="helper">Solo el logo y una foto del local. Se optimizan automáticamente antes de publicar.</p>'+(note?'<p class="sub" role="status">'+esc(note)+'</p>':'')+(state&&!state.writable?'<p class="note">Modo consulta</p>':'')+body+'<button type="button" class="btn outline" data-media-refresh '+(busy?'disabled':'')+'>Actualizar</button><button type="button" class="btn ghost" data-media-back '+(busy?'disabled':'')+'>Volver</button></div></div>';
 };
 async function load(message=''){busy=true;drop();note=message||'Consultando imágenes…';state=null;show();try{state=await media.state(bid);note=message;}catch{note='No se pudieron consultar las imágenes.';}finally{busy=false;show();}}
 root.addEventListener('change',async e=>{
  const kind=e.target.dataset?.mediaFile,file=e.target.files?.[0];if(!alive()||busy||!state?.writable||!kinds.includes(kind)||!file)return;
  busy=true;drop();note='Preparando imagen…';show();
  try{const blob=await (kind==='logo'?encodeLogo:encodeLocal)(file);if(!alive())return;draft={kind,blob,preview:URL.createObjectURL(blob)};note='Imagen lista para guardar.';}catch{note='No se pudo abrir o preparar esa imagen.';}finally{busy=false;show();}
 },{signal});
 root.addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t||busy||!alive())return;
  if(t.hasAttribute('data-media-back')){drop();closed=true;controller.abort();onBack();return;}
  if(t.hasAttribute('data-media-refresh')){await load();return;}
  if(t.hasAttribute('data-media-cancel')){drop();note='';show();return;}
  const kind=t.dataset.mediaRemove||(t.hasAttribute('data-media-save')?draft?.kind:null);
  if(!state?.writable||!kinds.includes(kind))return;
  const remove=!!t.dataset.mediaRemove;if(remove&&!globalThis.confirm('¿Quitar esta imagen de la página pública?'))return;
  const expected=state.slots[kind]?.revision??null,blob=draft?.blob;
  busy=true;note='Guardando…';show();let msg;
  try{if(remove)await media.remove(bid,kind,expected);else await media.put(bid,kind,expected,blob);msg='Imagen actualizada.';await onChanged();}catch(err){msg=err.message||'No se confirmó el cambio.';}
  if(alive())await load(msg);else drop();
 },{signal});
 load();
 return ()=>{closed=true;drop();controller.abort();};
}
