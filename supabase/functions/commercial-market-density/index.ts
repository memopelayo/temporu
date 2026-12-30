import {buildMarketGrid,parseCount} from './model.mjs';
const allowed=new Set(['https://temporu-pro-test.memopelayo.workers.dev','https://temporu-booking-router-test.memopelayo.workers.dev']);
Deno.serve(async (req)=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Origin':allowed.has(origin)?origin:'null','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
 const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers});
 if(origin&&!allowed.has(origin))return json({ok:false,message:'Origen no autorizado.'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return json({ok:false},405);
 const bearer=req.headers.get('authorization');
 if(!bearer?.startsWith('Bearer '))return json({ok:false,message:'Inicia sesión.'},401);
 const base=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY');
 if(!base||!anon)return json({ok:false,message:'Configuración interna no disponible.'},503);
 const authHeaders={Authorization:bearer,apikey:anon,'Content-Type':'application/json'};
 async function rpc(name:string){return fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:authHeaders,body:'{}',signal:AbortSignal.timeout(8000)});}
 try{
  const master=await rpc('is_platform_master');if(!master.ok||await master.json()!==true)return json({ok:false,message:'Acceso restringido.'},403);
  const key=Deno.env.get('GOOGLE_PLACES_AGGREGATE_KEY');
  const raw=await req.text();if(raw.length>2048)return json({ok:false,message:'Solicitud demasiado grande.'},413);
  let body;try{body=JSON.parse(raw);}catch{return json({ok:false,message:'Solicitud inválida.'},400);}
  if(body?.action==='status')return json({ok:true,configured:!!key});
  if(body?.action!=='analysis')return json({ok:false,message:'Acción inválida.'},400);
  if(!key)return json({ok:false,message:'Places Aggregate aún no está configurado.'},503);
  let cells;try{cells=buildMarketGrid(body.lat,body.lng,body.giro);}catch{return json({ok:false,message:'Zona o giro inválido.'},400);}
  const allowance=await rpc('master_market_analysis_reserve');if(!allowance.ok)return json({ok:false,message:'No fue posible reservar una consulta.'},503);
  if(await allowance.json()!==true)return json({ok:false,message:'Límite diario de análisis alcanzado.'},429);
  const results=await Promise.all(cells.map(async (c)=>{
   try{const r=await fetch('https://areainsights.googleapis.com/v1:computeInsights',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':key},body:JSON.stringify(c.request),signal:AbortSignal.timeout(12000)});if(!r.ok)return {...c.bounds,count:null};const v=await r.json();return {...c.bounds,count:parseCount(v.count)};}catch{return {...c.bounds,count:null};}
  }));
  if(results.every(c=>c.count===null))return json({ok:false,message:'Google no devolvió datos. Comprueba la habilitación, restricciones y cuota de Places Aggregate.'},502);
  return json({ok:true,cells:results,partial:results.some(c=>c.count===null),source:'Google Maps Places Aggregate'});
 }catch{return json({ok:false,message:'No se pudo consultar el servidor.'},503);}
});
