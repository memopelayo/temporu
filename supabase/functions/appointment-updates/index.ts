// The gateway accepts anonymous capability requests; authenticated business
// access is verified with a user-scoped RPC. No recipient/content from clients.
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { corsOk, json } from '../_shared/http.js';
import { temporuRuntime, deliveryAllowed } from '../_shared/temporu-runtime.mjs';
import { renderAppointmentUpdate } from '../_shared/appointment-update-email.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE=/^(?:[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$/;
const TOKEN=/^[a-f0-9]{64}$/;
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return corsOk();
 if(req.method!=='POST')return json({ok:false},405);
 let input;try{input=await req.json();if(!input||typeof input!=='object'||Array.isArray(input))return json({ok:false},400);}catch{return json({ok:false},400);}
 const url=Deno.env.get('SUPABASE_URL')||'',secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',anon=Deno.env.get('SUPABASE_ANON_KEY')||'';
 const dispatch=typeof input.dispatch==='string'&&UUID.test(input.dispatch)?input.dispatch:null;
 const runtime=temporuRuntime(url);
 if(dispatch){const expected=Deno.env.get('APPOINTMENT_DISPATCH_SECRET')||'';if(expected.length<32||req.headers.get('x-temporu-dispatch')!==expected)return json({ok:false},403);}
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
 if(!key||!from||Deno.env.get('CITA_EMAIL_ENABLED')!=='true'||Deno.env.get('APPOINTMENT_UPDATES_ENABLED')!=='true')return json({ok:false,reason:'not_configured'});
 let delivered=0;
 for(let n=0;n<(dispatch?1:8);n++){
  const claim=dispatch?await admin.rpc('appointment_mail_claim_dispatch',{p_dispatch:dispatch}):await admin.rpc('appointment_mail_claim',{p_code:code,p_token:token,p_appt:appointment});
  if(claim.error)return json({ok:false,reason:'queue_pending'});
  const row=claim.data;if(!row)break;
  if(typeof row.recipient!=='string'||row.recipient.length>320||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.recipient)){await admin.rpc('appointment_mail_finish',{p_id:row.id,p_state:'unknown',p_error:'invalid_recipient'});return json({ok:false,reason:'invalid_recipient'});}
  if(!deliveryAllowed(runtime,Deno.env.get('CITA_EMAIL_ENABLED'),row.recipient,[Deno.env.get('QA_EMAIL_ALLOWLIST'),Deno.env.get('QA_EMAIL_ALLOWLIST_EXTRA'),Deno.env.get('QA_BOOKING_EMAIL_ALLOWLIST')].filter(Boolean).join(','))){
   // QA non-allowlisted destination must not send, retry or leak recipient.
   await admin.rpc('appointment_mail_finish',{p_id:row.id,p_state:'unknown',p_error:'qa_delivery_disabled'});
   return json({ok:false,reason:'qa_delivery_disabled'});
  }
  let mail;try{mail=renderAppointmentUpdate(row.kind,row.payload,runtime.origin);}catch{
   await admin.rpc('appointment_mail_finish',{p_id:row.id,p_state:'unknown',p_error:'invalid_payload'});return json({ok:false,reason:'queue_pending'});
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
   await admin.rpc('appointment_mail_finish',{p_id:row.id,p_state:res.status===429?'failed':'unknown',p_error:'provider_http_'+res.status});return json({ok:false,reason:'provider_error'});
  }
  const finish=await admin.rpc('appointment_mail_finish',{p_id:row.id,p_state:'sent'});
  if(finish.error)return json({ok:false,reason:'delivery_uncertain'});
  delivered++;
 }
 return json({ok:true,delivered});
});
