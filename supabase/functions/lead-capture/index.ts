// Public intake, disabled until secrets and exact origins are configured.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const allowed = new Set((Deno.env.get("LEAD_ALLOWED_ORIGINS") || "").split(",").map(s=>s.trim()).filter(Boolean));
const secret=Deno.env.get("LEAD_TURNSTILE_SECRET"), salt=Deno.env.get("LEAD_RATE_SECRET");
const divisions=new Set(["negocios","salud"]), tools=new Set(["catalogo","rentabilidad","honorarios","cancelaciones","recordatorios","agenda","pagos","qr"]);
Deno.serve(async req=>{
 const origin=req.headers.get("origin")||"";
 if(!allowed.has(origin))return new Response("Forbidden",{status:403});
 const headers={"Access-Control-Allow-Origin":origin,"Vary":"Origin","Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
 const reply=(status:number,message:string)=>new Response(JSON.stringify({ok:status===200,message}),{status,headers});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,"Método no permitido.");
 if(!secret||!salt)return reply(503,"Captación no disponible.");
 try{
  const raw=await req.text();if(raw.length>4096)return reply(413,"Solicitud demasiado grande.");
  const {division,tool,email,consent,token}=JSON.parse(raw);
  if(!divisions.has(division)||!tools.has(tool)||typeof email!=="string"||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())||consent!==true||typeof token!=="string"||token.length>2048)return reply(400,"Revisa los campos.");
  const verification=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret,response:token})});
  const captcha=await verification.json();
  if(!captcha.success||captcha.hostname!==new URL(origin).hostname||captcha.action!=="lead_capture")return reply(400,"Verifica la solicitud e inténtalo de nuevo.");
  const ip=req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()||"unknown";
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(salt),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(ip));
  const bucket=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
  const {data,error}=await client.rpc("commercial_lead_capture",{p_division:division,p_email:email,p_tool:tool,p_bucket:bucket});
  if(error)return reply(503,"No se pudo registrar la solicitud.");
  if(!data)return reply(429,"Intenta más tarde.");
  return reply(200,"Solicitud recibida.");
 }catch{return reply(400,"No se pudo procesar la solicitud.");}
});
