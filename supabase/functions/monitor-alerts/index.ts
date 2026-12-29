// Only a signed OIDC token from the dedicated production availability workflow
// may ask for a digest. Recipients and counts come from the database, never request input.
import {createClient} from 'npm:@supabase/supabase-js@2.49.1';
import {createRemoteJWKSet,jwtVerify} from 'npm:jose@5.9.6';
const issuer='https://token.actions.githubusercontent.com';
const jwks=createRemoteJWKSet(new URL(issuer+'/.well-known/jwks'));
function response(status:number){return new Response(null,{status,headers:{'Cache-Control':'no-store'}});}
Deno.serve(async(req)=>{
 if(req.method!=='POST')return response(405);
 const project=Deno.env.get('SUPABASE_URL')||'';
 if(new URL(project||'https://invalid.invalid').hostname!=='akykvhposjgtfuferewp.supabase.co')return response(403);
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer ')||auth.length>12000)return response(401);
 try{
  const {payload}=await jwtVerify(auth.slice(7),jwks,{issuer,audience:'temporu-monitor-alerts',algorithms:['RS256'],requiredClaims:['exp','iat','sub']});
  if(payload.repository!=='memopelayo/temporu'||String(payload.repository_id)!=='1502329715'||payload.ref!=='refs/heads/main'||payload.workflow_ref!=='memopelayo/temporu/.github/workflows/production-availability.yml@refs/heads/main'||!['schedule','workflow_dispatch'].includes(String(payload.event_name)))return response(403);
 }catch{return response(401);}
 const key=Deno.env.get('BREVO_API_KEY'),sender=Deno.env.get('BREVO_SENDER_EMAIL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!key||!sender||!service)return response(503);
 const admin=createClient(project,service,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data:claim,error}=await admin.rpc('monitor_alert_claim');
 if(error)return response(503);
 if(!claim)return response(204);
 const text='Temporu detectó '+Number(claim.groups)+' grupo(s) de incidencias técnicas pendientes ('+Number(claim.events)+' eventos registrados).\n\nRevisa el panel interno: https://temporu.com/app/ops/index.html\n\nLos reportes son señales técnicas; no confirman por sí solos la causa del fallo.';
 let state='unknown';
 try{
  const result=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':key,'Content-Type':'application/json'},body:JSON.stringify({sender:{email:sender,name:'Temporu · Operación'},to:[{email:claim.recipient}],subject:'Temporu | Incidencias técnicas pendientes',textContent:text}),signal:AbortSignal.timeout(12000)});
  state=result.ok?'sent':result.status>=400&&result.status<500?'failed':'unknown';
 }catch{state='unknown';}
 const finish=await admin.rpc('monitor_alert_finish',{p_id:claim.id,p_state:state});
 return response(state==='sent'&&!finish.error?204:503);
});
