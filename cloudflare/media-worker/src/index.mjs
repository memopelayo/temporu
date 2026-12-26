// Private processing service. The future trusted gateway authorizes tenant/role/plan.
const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PATH=new RegExp('^/internal/media/('+UUID+')/(logo|local)/('+UUID+')\\.webp$');
const LIMITS={logo:{bytes:128000,edge:384,steps:[[384,88],[384,78],[256,78]]},local:{bytes:300000,edge:1200,steps:[[1200,84],[1200,74],[900,74]]}};
const MAX_INPUT=2*1024*1024;
const TYPES=new Set(['image/jpeg','image/png','image/webp']);
const enc=new TextEncoder();
const digest=async bytes=>new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
class Invalid extends Error{constructor(status,code){super(code);this.status=status;}}
const fail=(status,code)=>{throw new Invalid(status,code);};
const str=(b,n,len)=>String.fromCharCode(...b.subarray(n,n+len));
function signature(b){
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b.length>=8&&[137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x))return 'image/png';
 if(b.length>=12&&str(b,0,4)==='RIFF'&&str(b,8,4)==='WEBP')return 'image/webp';
 return null;
}
function format(f){return ({jpeg:'image/jpeg',jpg:'image/jpeg',png:'image/png',webp:'image/webp'})[f]??f;}
function dimensions(info,maxEdge,maxPixels){
 return Number.isSafeInteger(info?.width)&&Number.isSafeInteger(info?.height)&&info.width>0&&info.height>0&&Math.max(info.width,info.height)<=maxEdge&&info.width*info.height<=maxPixels;
}
// A strict RIFF allowlist: no metadata chunks, animation, unknown chunks or trailing data.
export function cleanWebp(b){
 if(signature(b)!=='image/webp'||b.length<20)return false;
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(d.getUint32(4,true)!==b.length-8)return false;
 let at=12,images=0,extended=false,alpha=false;
 while(at+8<=b.length){
  const tag=str(b,at,4),len=d.getUint32(at+4,true),end=at+8+len+(len%2);
  if(end>b.length||len===0||(len%2&&b[end-1]!==0))return false;
  if(tag==='VP8X'){
   if(extended||at!==12||len!==10||(b[at+8]&~0x10)!==0||b[at+9]||b[at+10]||b[at+11])return false;
   extended=true;
  }else if(tag==='ALPH'){
   if(!extended||alpha||images||!(b[20]&0x10))return false;
   alpha=true;
  }else if(tag==='VP8 '||tag==='VP8L'){
   if(++images!==1||(tag==='VP8L'&&alpha))return false;
  }else return false;
  at=end;
 }
 return at===b.length&&images===1;
}
async function authorized(request,secret){
 const value=request.headers.get('authorization')??'';
 if(typeof secret!=='string'||secret.length<32||value.length>512||!value.startsWith('Bearer '))return false;
 const [a,b]=await Promise.all([digest(enc.encode(value.slice(7))),digest(enc.encode(secret))]);
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
 return diff===0;
}
async function readBounded(body,maximum){
 if(!body)fail(400,'missing_body');
 const reader=body.getReader(),chunks=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maximum){await reader.cancel().catch(()=>{});fail(413,'too_large');}chunks.push(value);}
 }finally{reader.releaseLock();}
 if(!size)fail(400,'empty_body');
 const out=new Uint8Array(size);let n=0;for(const c of chunks){out.set(c,n);n+=c.byteLength;}return out;
}
const stream=bytes=>new Blob([bytes]).stream();
async function info(binding,bytes){try{return await binding.info(stream(bytes));}catch{fail(422,'invalid_image');}}
async function optimize(binding,bytes,type,kind){
 if(signature(bytes)!==type)fail(415,'invalid_media_type');
 const source=await info(binding,bytes);
 if(format(source?.format)!==type||!dimensions(source,4096,16000000))fail(422,'invalid_image');
 const limits=LIMITS[kind];
 for(const [edge,quality] of limits.steps){
  const output=await binding.input(stream(bytes)).transform({width:edge,height:edge,fit:'scale-down'}).output({format:'image/webp',quality,anim:false});
  const response=output.response();
  if(!response.ok)fail(502,'processing_failed');
  let data;
  try{data=await readBounded(response.body,limits.bytes);}catch(e){if(e instanceof Invalid&&e.status===413)continue;throw e;}
  if(!cleanWebp(data))fail(502,'unsafe_output');
  const result=await info(binding,data);
  if(format(result?.format)!=='image/webp'||!dimensions(result,edge,edge*edge)||result.width>source.width||result.height>source.height)fail(502,'invalid_output');
  return {bytes:data,sha256:hex(await digest(data)),width:result.width,height:result.height};
 }
 fail(422,'cannot_optimize');
}
const freshUpload=request=>{const stamp=request.headers.get('x-media-issued-at')??'';const now=Date.now();return /^\d{13}$/.test(stamp)&&Number(stamp)<=now+60000&&now-Number(stamp)<600000;};
export default {async fetch(request,env){
 try{
  const deleting=request.method==='DELETE';
  if(deleting){
   if(env?.MEDIA_GC_ENABLED!=='true'||!env.MEDIA_GC_SECRET||env.MEDIA_GC_SECRET===env.MEDIA_INTERNAL_SECRET||!await authorized(request,env.MEDIA_GC_SECRET))return json(401,{error:'unauthorized'});
  }else if(!await authorized(request,env?.MEDIA_INTERNAL_SECRET))return json(401,{error:'unauthorized'});
  const url=new URL(request.url),match=PATH.exec(url.pathname);
  if(!match||url.search)return json(404,{error:'not_found'});
  const [,bid,kind,id]=match,key=bid+'/'+kind+'/'+id+'.webp';
  if(!env.MEDIA)return json(503,{error:'unavailable'});
  if(deleting){
   const token=request.headers.get('x-media-gc-token')??'';
   if(!new RegExp('^'+UUID+'$').test(token))return json(400,{error:'invalid_claim'});
   await env.MEDIA.delete(key);
   if(await env.MEDIA.head(key))return json(502,{error:'deletion_not_confirmed'});
   return new Response(null,{status:204,headers:{'cache-control':'no-store'}});
  }
  if(!env.IMAGES)return json(503,{error:'unavailable'});
  if(request.method==='HEAD'||request.method==='GET'){
   const object=request.method==='HEAD'?await env.MEDIA.head(key):await env.MEDIA.get(key);
   if(!object)return new Response(null,{status:404,headers:{'cache-control':'no-store'}});
   const m=object.customMetadata??{},w=Number(m.width),h=Number(m.height);
   if(m.kind!==kind||!(/^[0-9a-f]{64}$/).test(m.sha256??'')||!dimensions({width:w,height:h},LIMITS[kind].edge,LIMITS[kind].edge**2)||!Number.isSafeInteger(object.size)||object.size<1||object.size>LIMITS[kind].bytes||object.httpMetadata?.contentType!=='image/webp')return new Response(null,{status:502,headers:{'cache-control':'no-store'}});
   return new Response(request.method==='GET'?object.body:null,{headers:{'cache-control':'no-store','content-type':'image/webp','content-length':String(object.size),'x-media-sha256':m.sha256,'x-media-width':String(w),'x-media-height':String(h)}});
  }
  if(request.method!=='PUT')return json(405,{error:'method_not_allowed'});
  if(!freshUpload(request))return json(409,{error:'upload_expired'});
  const type=request.headers.get('content-type');
  if(!TYPES.has(type))fail(415,'invalid_media_type');
  const length=request.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_INPUT))fail(413,'too_large');
  const bytes=await readBounded(request.body,MAX_INPUT);
  if(length!==null&&Number(length)!==bytes.length)fail(400,'invalid_length');
  const result=await optimize(env.IMAGES,bytes,type,kind);
  if(!freshUpload(request))return json(409,{error:'upload_expired'});
  const written=await env.MEDIA.put(key,result.bytes,{
   onlyIf:new Headers({'If-None-Match':'*'}),
   httpMetadata:{contentType:'image/webp',cacheControl:'private, no-store'},
   customMetadata:{kind,sha256:result.sha256,width:String(result.width),height:String(result.height)}
  });
  if(written===null)return json(409,{error:'version_exists'});
  return json(201,{key,sha256:result.sha256,width:result.width,height:result.height,bytes:result.bytes.length});
 }catch(e){return e instanceof Invalid?json(e.status,{error:e.message}):json(502,{error:'processing_failed'});}
}};
