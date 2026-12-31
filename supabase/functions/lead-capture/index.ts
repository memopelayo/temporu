// Public intake; fails closed until the owner configures exact origins and secrets.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
const env=(name:string)=>Deno.env.get(name)||"";
const allowed=new Set(env("LEAD_ALLOWED_ORIGINS").split(",").map(s=>s.trim()).filter(Boolean));
const secret=env("LEAD_TURNSTILE_SECRET"), sitekey=env("LEAD_TURNSTILE_SITE_KEY"), salt=env("LEAD_RATE_SECRET");
const active=env("LEAD_CAPTURE_ENABLED")==="true"&&Boolean(secret&&sitekey&&salt&&env("SUPABASE_URL")&&env("SUPABASE_SERVICE_ROLE_KEY"));
const mailActive=env("LEAD_EMAIL_ENABLED")==="true"&&Boolean(env("BREVO_API_KEY")&&(env("LEAD_SENDER_EMAIL")||env("BREVO_SENDER_EMAIL")));
const tools=new Set(["catalogo","rentabilidad","honorarios","cancelaciones","recordatorios","agenda","pagos","qr"]);
const professions:Record<string,string[]>={salud:["Psicología / psicoterapia","Medicina","Odontología","Nutrición","Fisioterapia","Otra especialidad de salud"],negocios:["Barbería","Salón de belleza","Uñas / pestañas","Spa / estética","Estudio de tatuaje","Otro negocio de citas"]};
const timeout=()=>AbortSignal.timeout(8000);
async function sendConfirmation(email:string,division:string,claim:string):Promise<string>{
 // Acknowledge the specific inbound request; not a marketing subscription.
 const brand=division==="salud"?"Temporu Salud":"Temporu Negocios";
 const next=division==="salud"?"Te contactaremos cuando tengamos información sobre la disponibilidad.":"Te contactaremos para resolver tus dudas y mostrarte las opciones disponibles.";
 try{
  const result=await fetch("https://api.brevo.com/v3/smtp/email",{
   method:"POST",headers:{"api-key":env("BREVO_API_KEY"),"Content-Type":"application/json",accept:"application/json"},
   body:JSON.stringify({sender:{name:brand,email:(env("LEAD_SENDER_EMAIL")||env("BREVO_SENDER_EMAIL"))},to:[{email}],...(env("LEAD_REPLY_TO")?{replyTo:{email:env("LEAD_REPLY_TO")}}:{}),
    subject:"Recibimos tu solicitud · "+brand,
    textContent:"Hola. Gracias por tu interés en "+brand+". Recibimos tu solicitud de información. "+next+" Puedes seguir usando nuestras herramientas gratuitas sin registrarte. Si no solicitaste información o deseas cancelar el contacto, responde a este correo. Aviso de privacidad: https://temporu.com/privacidad/",
    headers:{idempotencyKey:claim},tags:["temporu-lead-confirmacion",division]}),redirect:"error",signal:timeout()
  });
  return result.ok?"sent":result.status>=500||result.status===429||result.status===409?"uncertain":"failed";
 }catch{return "uncertain";}
}
Deno.serve(async req=>{
 const origin=req.headers.get("origin")||"";
 if(!allowed.has(origin))return new Response("Forbidden",{status:403,headers:{"Cache-Control":"no-store"}});
 const headers={"Access-Control-Allow-Origin":origin,"Vary":"Origin","Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
 const reply=(status:number,payload:Record<string,unknown>)=>new Response(JSON.stringify(payload),{status,headers});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method==="GET")return active?reply(200,{ok:true,sitekey}):reply(503,{ok:false,message:"Captación no disponible."});
 if(req.method!=="POST")return reply(405,{ok:false,message:"Método no permitido."});
 if(!active)return reply(503,{ok:false,message:"Captación no disponible."});
 try{
  if(Number(req.headers.get("content-length")||0)>4096)return reply(413,{ok:false,message:"Solicitud demasiado grande."});
  const reader=req.body?.getReader();let size=0;const chunks:Uint8Array[]=[];
  if(!reader)return reply(400,{ok:false,message:"Solicitud inválida."});
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return reply(413,{ok:false,message:"Solicitud demasiado grande."});}chunks.push(value);}
  const raw=new TextDecoder().decode(new Uint8Array(await new Blob(chunks).arrayBuffer()));
  const {division,tool,email,profession,consent,token}=JSON.parse(raw);
  if(!Object.hasOwn(professions,division)||!tools.has(tool)||typeof email!=="string"||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())||!professions[division].includes(profession)||consent!==true||typeof token!=="string"||token.length>2048)return reply(400,{ok:false,message:"Revisa los campos."});
  const verification=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret,response:token}),signal:timeout()});
  const captcha=await verification.json();
  if(!captcha.success||captcha.hostname!==new URL(origin).hostname||captcha.action!=="lead_capture")return reply(400,{ok:false,message:"Verifica la solicitud e inténtalo de nuevo."});
  const ip=req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()||"unknown";
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(salt),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(ip));
  const bucket=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  const client=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
  const {data,error}=await client.rpc("commercial_lead_capture_v2",{p_division:division,p_email:email,p_tool:tool,p_bucket:bucket,p_profession:profession,p_send_confirmation:mailActive});
  if(error)return reply(503,{ok:false,message:"No se pudo registrar la solicitud."});
  if(!data?.ok)return reply(429,{ok:false,message:"Intenta más tarde."});
  if(data.claim){
   const state=await sendConfirmation(email.trim().toLowerCase(),division,data.claim);
   // Any uncertain/failed result needs human review; never resend automatically.
   await client.rpc("commercial_lead_confirmation_result",{p_claim:data.claim,p_state:state});
  }
  return reply(200,{ok:true,message:"Solicitud recibida. Gracias por tu interés."});
 }catch{return reply(400,{ok:false,message:"No se pudo procesar la solicitud."});}
});
