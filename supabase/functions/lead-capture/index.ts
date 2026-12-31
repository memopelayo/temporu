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

/** One transactional email layout for both divisions. All URLs and HTML copy are fixed, not user input. */
function confirmationContent(division:string) {
 const health=division==="salud";
 const brand=health?"Temporu Salud":"Temporu Negocios";
 const label=health?"Salud":"Negocios";
 const p=health?"#1F4E6E":"#1B4332";
 const surface=health?"#EAF1F6":"#F4EFE6";
 const soft=health?"#F2F7FA":"#F7F4EE";
 const ink=health?"#14293A":"#162A22";
 const sec=health?"#4E5C67":"#525754";
 const line=health?"#D6E1EA":"#E5E1D9";
 const logo=health?"https://temporu.com/assets/salud-proximamente/img/temporu-salud-logo.png":"https://temporu.com/assets/logo-temporu.png";
 const mascot=health?"https://temporu.com/assets/salud-proximamente/img/temporu-salud-doctor.png":"https://temporu.com/assets/mascotas/general-02-ejecutivo.png";
 const next=health?"Estamos preparando Temporu Salud para ayudarte a organizar tus citas y la gestión de tu consultorio. Te contactaremos cuando tengamos novedades sobre el lanzamiento.":"Temporu Negocios te ayuda a organizar tus citas y gestionar tu negocio. Te contactaremos para resolver tus dudas y mostrarte las opciones disponibles.";
 const catalog="https://temporu.com/"+(health?"salud":"negocios")+"/herramientas/";
 const privacy="https://temporu.com/privacidad/";
 const footer="Recibiste este correo porque solicitaste información sobre "+brand+". Si no lo solicitaste o deseas cancelar el contacto, responde a este mensaje.";
 const intro="¡Hola! Recibimos tu solicitud de información.";
 const more="Mientras tanto, sigue aprovechando nuestras herramientas gratuitas, sin necesidad de registrarte.";
 const subject="Gracias por tu interés en "+brand;
 const textContent=[intro,next,more,"Explorar herramientas gratuitas: "+catalog,"Hasta pronto,","El equipo de "+brand,footer,"Aviso de privacidad: "+privacy].join("\n\n");
 const htmlContent=`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${subject}</title></head>
<body style="margin:0;padding:0;background-color:${surface};font-family:Arial,Helvetica,sans-serif;color:${ink};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">Recibimos tu solicitud. Gracias por tu interés en ${brand}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${surface}" style="width:100%;background-color:${surface};"><tr><td align="center" style="padding:18px 10px;">
<!--[if mso]><table role="presentation" width="580" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="width:100%;max-width:580px;background-color:#FFFFFF;border:1px solid ${line};border-radius:16px;border-spacing:0;">
<tr><td style="padding:22px 22px;background-color:#FFFFFF;border-radius:16px 16px 0 0;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle"><img src="${logo}" alt="Temporu" width="140" style="display:block;width:140px;max-width:100%;height:auto;border:0;"></td><td valign="middle" style="padding-left:12px;"><span style="display:block;border-left:1px solid ${line};padding-left:12px;font-family:Arial,Helvetica,sans-serif;font-size:20px;line-height:24px;color:${p};">${label}</span></td></tr></table>
</td></tr>
<tr><td bgcolor="${surface}" style="padding:16px 18px 16px 22px;background-color:${surface};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="61%" valign="middle" style="padding-right:6px;color:${p};"><p style="margin:0 0 12px;font-size:11px;line-height:16px;letter-spacing:.3px;font-weight:bold;">SOLICITUD RECIBIDA</p><h1 style="margin:0;font-size:32px;line-height:1.16;font-weight:normal;color:${p};">Gracias por tu interés.</h1></td>
<td width="39%" align="center" valign="middle"><img src="${mascot}" width="184" alt="" style="display:block;width:100%;max-width:184px;height:auto;border:0;"></td>
</tr></table>
</td></tr>
<tr><td style="padding:24px 22px;color:${ink};font-size:16px;line-height:1.55;">
<p style="margin:0 0 17px;">${intro}</p><p style="margin:0 0 17px;color:${sec};">${next}</p><p style="margin:0 0 21px;color:${sec};">${more}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${p}" style="border-radius:28px;background-color:${p};"><a href="${catalog}" style="display:block;padding:14px 12px;border-radius:28px;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:bold;line-height:20px;">Explorar herramientas gratuitas</a></td></tr></table>
<p style="margin:18px 0 0;">Hasta pronto,<br><span style="color:${p};">El equipo de ${brand}</span></p>
</td></tr>
<tr><td bgcolor="${soft}" style="padding:16px 22px 20px;border-top:1px solid ${line};border-radius:0 0 16px 16px;background-color:${soft};font-size:12px;line-height:1.5;color:${sec};"><p style="margin:0 0 9px;">${footer}</p><a href="${privacy}" style="color:${p};text-decoration:underline;">Aviso de privacidad</a> &nbsp;·&nbsp; <a href="https://temporu.com/" style="color:${p};text-decoration:underline;">temporu.com</a></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
 return {brand,subject,textContent,htmlContent};
}

async function sendConfirmation(email:string,division:string,claim:string):Promise<string>{
 // Acknowledge the specific inbound request; not a marketing subscription.
 const {brand,subject,textContent,htmlContent}=confirmationContent(division);
 try{
  const result=await fetch("https://api.brevo.com/v3/smtp/email",{
   method:"POST",headers:{"api-key":env("BREVO_API_KEY"),"Content-Type":"application/json",accept:"application/json"},
   body:JSON.stringify({sender:{name:brand,email:(env("LEAD_SENDER_EMAIL")||env("BREVO_SENDER_EMAIL"))},to:[{email}],...(env("LEAD_REPLY_TO")?{replyTo:{email:env("LEAD_REPLY_TO")}}:{}),
    subject,textContent,htmlContent,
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
