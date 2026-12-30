import {corsOk,json} from '../_shared/http.js';
import {requireMaster} from '../_shared/master.js';
import {temporuRuntime} from '../_shared/temporu-runtime.mjs';

let cached:{at:number,value:unknown}|null=null;
const timeout=()=>AbortSignal.timeout(4500);
async function hosting(origin:string) {
  try {
    const r=await fetch(origin+'/alta/',{method:'GET',redirect:'manual',signal:timeout()});
    await r.body?.cancel();
    return {ok:r.ok,status:r.status};
  }catch{return {ok:false,status:null};}
}
async function brevo() {
  const key=Deno.env.get('BREVO_API_KEY');
  if(!key)return {ok:false,reason:'not_configured',plans:[]};
  try{
    const r=await fetch('https://api.brevo.com/v3/account',{headers:{'api-key':key,accept:'application/json'},redirect:'error',signal:timeout()});
    if(!r.ok)return {ok:false,reason:'provider_error',plans:[]};
    const payload=await r.json();
    // Never return or persist the account payload, key, SMTP details, or personal data.
    const plans=(Array.isArray(payload?.plan)?payload.plan:[]).filter((p: any)=>typeof p?.type==='string'&&Number.isFinite(p?.credits))
      .slice(0,10).map((p:any)=>({type:p.type.slice(0,40),credits:p.credits,creditsType:typeof p.creditsType==='string'?p.creditsType.slice(0,40):''}));
    return {ok:true,plans};
  }catch{return {ok:false,reason:'unavailable',plans:[]};}
}
Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return corsOk();
  if(req.method!=='POST')return json({ok:false},405);
  const gate=await requireMaster(req);
  if(gate.error)return gate.error;
  const runtime=temporuRuntime(Deno.env.get('SUPABASE_URL'));
  if(!runtime)return json({ok:false},503);
  if(cached&&Date.now()-cached.at<60000)return json(cached.value);
  // QA and production use only fixed, server-selected URLs.
  const origin=runtime.kind==='qa'?'https://temporu-pro-test.memopelayo.workers.dev':runtime.origin;
  const [cloudflare,mail]=await Promise.all([hosting(origin),brevo()]);
  const value={ok:true,checkedAt:new Date().toISOString(),cloudflare,brevo:mail};
  cached={at:Date.now(),value};
  return json(value);
});