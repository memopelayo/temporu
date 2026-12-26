const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isUuid=x=>typeof x==='string'&&UUID.test(x);
const caps={logo:{bytes:128000,edge:384},local:{bytes:300000,edge:1200}};
const types=new Set(['image/jpeg','image/png','image/webp']);
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'authorization, apikey, x-client-info, content-type','access-control-allow-methods':'GET, PUT, DELETE, OPTIONS','cache-control':'no-store','x-content-type-options':'nosniff'};
class Fault extends Error{constructor(status,code){super(code);this.status=status;}}
const stop=(status,code)=>{throw new Fault(status,code);};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...cors,'content-type':'application/json'}});
async function bounded(body,max){
 if(!body)stop(400,'invalid_image');
 const reader=body.getReader(),parts=[];let n=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel().catch(()=>{});stop(413,'too_large');}parts.push(value);}}finally{reader.releaseLock();}
 if(!n)stop(400,'invalid_image');const out=new Uint8Array(n);let offset=0;for(const item of parts){out.set(item,offset);offset+=item.length;}return out;
}
const statusFor=code=>code==='42501'?403:code==='40001'?409:code==='P0001'?429:code==='22023'?400:502;
async function rpc(db,name,args){const {data,error}=await db.rpc(name,args);if(error)stop(statusFor(error.code),'media_not_confirmed');return data;}
function endpoint(base,bid,kind,version){
 const u=new URL(base);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)stop(503,'media_unavailable');
 return u.origin+'/internal/media/'+bid+'/'+kind+'/'+version+'.webp';
}
function responseMetadata(raw,bid,kind,v){
 const c=caps[kind];
 return raw?.key===bid+'/'+kind+'/'+v+'.webp'&&/^[a-f0-9]{64}$/.test(raw.sha256??'')&&Number.isInteger(raw.bytes)&&raw.bytes>0&&raw.bytes<=c.bytes&&Number.isInteger(raw.width)&&raw.width>0&&raw.width<=c.edge&&Number.isInteger(raw.height)&&raw.height>0&&raw.height<=c.edge;
}
export function createMediaHandler({db,authenticate,workerUrl,secret,fetcher=fetch,publicOnly=false,enabled=false}){
 return async req=>{
  try{
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
   if(!enabled||typeof secret!=='string'||secret.length<32||!workerUrl)stop(503,'media_unavailable');
   const u=new URL(req.url),bid=u.searchParams.get('bid'),kind=u.searchParams.get('kind'),v=u.searchParams.get('version');
   if(!isUuid(bid)||kind!==null&&!Object.hasOwn(caps,kind))stop(400,'invalid_request');
   if(publicOnly){
    if(req.method!=='GET')stop(405,'method_not_allowed');
    const active=await rpc(db,'business_media_public',{p_bid:bid});
    if(!active)stop(404,'not_found');
    if(!kind&&!v)return reply(200,active);
    if(!kind||!isUuid(v)||active[kind]?.version!==v)stop(404,'not_found');
    const result=await fetcher(endpoint(workerUrl,bid,kind,v),{headers:{authorization:'Bearer '+secret},redirect:'error'});
    if(!result.ok||result.headers.get('content-type')!=='image/webp')stop(502,'media_unavailable');
    const bytes=await bounded(result.body,caps[kind].bytes);
    // Prevent returning a version replaced while the storage read was in flight.
    const latest=await rpc(db,'business_media_public',{p_bid:bid});
    if(latest?.[kind]?.version!==v)stop(404,'not_found');
    return new Response(bytes,{headers:{...cors,'content-type':'image/webp'}});
   }
   const actor=await authenticate(req);if(!isUuid(actor))stop(401,'unauthorized');
   const args={p_bid:bid,p_actor:actor};
   if(req.method==='GET'&&!kind)return reply(200,await rpc(db,'business_media_state',args));
   if(!['PUT','DELETE'].includes(req.method)||!kind)stop(405,'method_not_allowed');
   const expected=u.searchParams.get('expected');if(expected!==null&&!isUuid(expected))stop(400,'invalid_request');
   const input={...args,p_kind:kind,p_expected:expected};
   if(req.method==='DELETE')return reply(200,await rpc(db,'business_media_remove',input));
   const mime=req.headers.get('content-type');if(!types.has(mime))stop(415,'invalid_image');
   const length=req.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>2*1024*1024))stop(413,'too_large');
   const bytes=await bounded(req.body,2*1024*1024);
   const issued=String(Date.now()); // capture BEFORE reserving, so a delayed call cannot refresh an old attempt
   const version=await rpc(db,'business_media_begin',input);
   if(!isUuid(version))stop(502,'media_not_confirmed');
   const result=await fetcher(endpoint(workerUrl,bid,kind,version),{method:'PUT',headers:{authorization:'Bearer '+secret,'content-type':mime,'x-media-issued-at':issued},body:bytes,redirect:'error',signal:AbortSignal.timeout(30000)});
   if(result.status!==201)stop(502,'media_not_confirmed');
   const raw=await result.json();if(!responseMetadata(raw,bid,kind,version))stop(502,'media_not_confirmed');
   return reply(200,await rpc(db,'business_media_finish',{...args,p_kind:kind,p_version:version,p_sha:raw.sha256,p_bytes:raw.bytes,p_width:raw.width,p_height:raw.height}));
  }catch(e){return e instanceof Fault?reply(e.status,{error:e.message}):reply(502,{error:'media_not_confirmed'});}
 };
}
