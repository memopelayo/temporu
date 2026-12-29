// The gateway accepts anonymous capability requests; authenticated business
// access is verified with a user-scoped RPC. No recipient/content from clients.
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { corsOk, json } from '../_shared/http.js';
import { requestRuntime, deliveryAllowed, combinedQaAllowlist } from '../_shared/temporu-runtime.mjs';
import { renderAppointmentUpdate } from '../_shared/appointment-update-email.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE=/^(?:[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$/;
const TOKEN=/^[a-f0-9]{64}$/;
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return corsOk();
 if(req.method!=='POST')return json({ok:false},405);
 let input;try{input=await req.json();}catch{return json({ok:false},400);}
 const url=Deno.env.get('SUPABASE_URL')||'',secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',anon=Deno.env.get('SUPABASE_ANON_KEY')||'';
 const dispatch=typeof input.dispatch==='string'&&UUID.test(input.dispatch)?input.dispatch:null;
 const origin=req.headers.get('origin')||(dispatch&&url.includes('rtvtfhdwfemyjfqjpnrm')?'https://temporu-pro-test.memopelayo.workers.dev':null);
 const runtime=requestRuntime(url,origin,Deno.env.get('PRO_QA_ORIGIN'));
 if(!runtime||!secret)return json({ok:false,reason:'not_configured'});
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 let code=typeof input.code==='string'&&CODE.test(input.code)?input.code:null;
 let token=typeof input.token==='string'&&TOKEN.test(input.token)?input.token:null;
 let appointment=null;
 if(!dispatch&&!code&&!token){
  const authorization=req.headers.get('authorization')||'';
  if(!anon||!UUID.test(String(input.business||''))||!UUID.test(String(input.appointment||''))||!authorization.startsWith('Bearer '))return json({ok:false},403);
  const client=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const user=await client.auth.getUser();
  if(user.error||!user.data?.user)return json({ok:false},403);
  const check=await client.rpc('appointment_mail_access',{p_bid:input.business,p_appt:input.appointment});
  if(check.error||check.data!==true)return json({ok:false},403);appointment=input.appointment;
 }
 const key=Deno.env.get('BREVO_API_KEY')||'',from=Deno.env.get('BREVO_SENDER_EMAIL')||'';
 if(!key||!from||Deno.env.get('CITA_EMAIL_ENABLED')!=='true')return json({ok:false,reason:'not_configured'});
 let delivered=0;
 for(let n=0;n<(dispatch?1:8);n++){
  const claim=dispatch?await admin.rpc('appointment_mail_claim_dispatch',{p_dispatch:dispatch}):await admin.rpc('appointment_mail_claim',{p_code:code,p_token:token,p_appt:appointment});
  if(claim.error)return json({ok:false,reason:'queue_pending'});
  const row=claim.data;if(!row)break;
  if(!deliveryAllowed(runtime,Deno.env.get('CITA_EMAIL_ENABLED'),row.recipient,combinedQaAllowlist(combinedQaAllowlist(Deno.env.get('QA_EMAIL_ALLOWLIST'),Deno.env.get('QA_EMAIL_ALLOWLIST_EXTRA')),Deno.env.get('QA_BOOKING_EMAIL_ALLOWLIST')))){
   // QA non-allowlisted destination must not send, retry or leak recipient.
   await admin.rpc('appointment_mail_finish',{p_id:row.id,p_state:'unknown',p_error:'qa_delivery_disabled'});
   return json({ok:false,reason:'qa_delivery_disabled'});
  }
  let mail;try{mail=renderAppointmentUpdate(row.kind,row.payload,runtime.origin);}catch{
   await admin.rpc('appointment_mail_finish',{p_id:row.id,p_state:'failed',p_error:'invalid_payload'});return json({ok:false,reason:'queue_pending'});
  }
  let res;
  try{
   res=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':key,'Content-Type':'application/json','Accept':'application/json'},
    body:JSON.stringify({sender:{email:from,name:Deno.env.get('BREVO_SENDER_NAME')||'Temporu'},to:[{email:row.recipient}],subject:mail.subject,htmlContent:mail.html,textContent:mail.text})});
  }catch{
   // A timeout might mean the provider accepted the message; never resend blindly.
   await admin.rpc('appointment_mail_finish',{p_id:row.id,p_state:'unknown',p_error:'provider_uncertain'});return json({ok:false,reason:'delivery_uncertain'});
  }
  if(!res.ok){
   await admin.rpc('appointment_mail_finish',{p_id:row.id,p_state:res.status>=500?'unknown':'failed',p_error:'provider_http_'+res.status});return json({ok:false,reason:'provider_error'});
  }
  let providerMessageId=null;try{const accepted=await res.json();if(typeof accepted?.messageId==='string')providerMessageId=accepted.messageId;}catch{}
  const finish=await admin.rpc('appointment_mail_finish_v2',{p_id:row.id,p_state:'sent',p_provider_message_id:providerMessageId});
  if(finish.error)return json({ok:false,reason:'delivery_uncertain'});
  delivered++;
 }
 return json({ok:true,delivered});
});
