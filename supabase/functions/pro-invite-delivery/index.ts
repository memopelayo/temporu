import { corsOk, json } from '../_shared/http.js';
import { requireUser } from '../_shared/master.js';
import { temporuRuntime,deliveryAllowed } from '../_shared/temporu-runtime.mjs';
import { inviteUrl,renderProInvite } from '../_shared/pro-invite-mail.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return corsOk();
 if(req.method!=='POST')return json({ok:false},405);
 const gate=await requireUser(req);if(gate.error)return gate.error;
 const runtime=temporuRuntime(Deno.env.get('SUPABASE_URL'));
 const flag=Deno.env.get('PRO_INVITE_EMAIL_ENABLED');
 const key=Deno.env.get('BREVO_API_KEY'),from=Deno.env.get('BREVO_SENDER_EMAIL');
 if(!runtime||flag!=='true'||!key||!from)return json({ok:true,sent:false,reason:'not_configured'});
 let body;try{body=await req.json();}catch{return json({ok:false},400);}
 const brand=String(body?.brandId||''),id=String(body?.inviteId||'');
 if(!uuid.test(brand)||!uuid.test(id))return json({ok:false},400);
 // The recipient and invitation identity are resolved by the owner-scoped RPC, never by request data.
 const result=await gate.userClient.rpc('pro_request_invite_delivery',{p_brand:brand,p_id:id});
 if(result.error||!result.data)return json({ok:false,sent:false,reason:'not_available'},403);
 const row=result.data;
 if(!deliveryAllowed(runtime,flag,row.email,Deno.env.get('QA_EMAIL_ALLOWLIST')))return json({ok:true,sent:false,reason:'not_configured'});
 try{
  let hash=null;
  if(!row.confirmed){
   const link=await gate.admin.auth.admin.generateLink({type:'magiclink',email:row.email});
   if(link.error||!link.data?.properties?.hashed_token||link.data.user?.email?.toLowerCase()!==row.email)return json({ok:true,sent:false,reason:'auth_error'});
   hash=link.data.properties.hashed_token;
  }
  const origin=runtime.kind==='qa'&&Deno.env.get('PRO_QA_ORIGIN')==='https://temporu-pro-test.memopelayo.workers.dev'?'https://temporu-pro-test.memopelayo.workers.dev':runtime.origin;
  const url=inviteUrl({...runtime,origin},id,hash),mail=renderProInvite(row.brand_name,url,!row.confirmed);
  const sent=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':key,'content-type':'application/json',accept:'application/json'},
   body:JSON.stringify({sender:{email:from,name:Deno.env.get('BREVO_SENDER_NAME')||'Temporu'},to:[{email:row.email}],subject:mail.subject,htmlContent:mail.html,textContent:mail.text})});
  return json({ok:true,sent:sent.ok,reason:sent.ok?'':'provider_error'});
 }catch{return json({ok:true,sent:false,reason:'provider_error'});}
});