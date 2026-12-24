const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const valid=x=>typeof x==='string'&&UUID.test(x);
const enc=new TextEncoder();
async function auth(req,secret){
 const value=req.headers.get('authorization')??'';
 if(typeof secret!=='string'||secret.length<32||value.length>512||!value.startsWith('Bearer '))return false;
 const hash=async t=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(t)));
 const [a,b]=await Promise.all([hash(value.slice(7)),hash(secret)]);
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
const response=(status,body)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
function validClaim(x){return valid(x?.business_id)&&['logo','local'].includes(x?.kind)&&valid(x?.version)&&valid(x?.gc_token);}
export function createMaintenanceHandler({db,workerUrl,workerSecret,scheduleSecret,uploadSecret,enabled=false,allowArchived=false,fetcher=fetch}){
 return async req=>{
  if(req.method!=='POST')return response(405,{error:'method_not_allowed'});
  if(!enabled||!db||typeof workerSecret!=='string'||workerSecret.length<32||workerSecret===scheduleSecret||workerSecret===uploadSecret||scheduleSecret===uploadSecret)return response(503,{error:'maintenance_disabled'});
  if(!await auth(req,scheduleSecret))return response(401,{error:'unauthorized'});
  try{
   const u=new URL(workerUrl);
   if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)return response(503,{error:'maintenance_disabled'});
   if(new URL(req.url).search||req.body!==null)return response(400,{error:'invalid_request'});
   const {data,error}=await db.rpc('business_media_gc_claim',{p_limit:8,p_allow_archived:allowArchived===true});
   if(error||!Array.isArray(data)||data.length>8||!data.every(validClaim))return response(502,{error:'claim_failed'});
   let done=0,pending=0;
   for(const row of data){
    try{
     const path=u.origin+'/internal/media/'+row.business_id+'/'+row.kind+'/'+row.version+'.webp';
     const result=await fetcher(path,{method:'DELETE',headers:{authorization:'Bearer '+workerSecret,'x-media-gc-token':row.gc_token},redirect:'error',signal:AbortSignal.timeout(8000)});
     if(result.status!==204){pending++;continue;}
     const receipt=await db.rpc('business_media_gc_done',{p_version:row.version,p_token:row.gc_token});
     if(receipt.error||receipt.data!==true){pending++;continue;}done++;
    }catch{pending++;}
   }
   return response(pending?207:200,{claimed:data.length,done,pending});
  }catch{return response(502,{error:'maintenance_failed'});}
 };
}
