import {parseBookingPath,parseProBookingPath} from '../../../app/js/booking-routes.js';
const headers={'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow','x-content-type-options':'nosniff'};
const page=(status,title,message,method)=>new Response(method==='HEAD'?null:'<!doctype html><html lang="es-MX"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+' · Temporu</title><h1>'+title+'</h1><p>'+message+'</p><a href="/">Volver a Temporu</a></html>',{status,headers});
export function createRouter({fetcher=fetch}={}){
 return {async fetch(request,env){
  const u=new URL(request.url);
  // Fixed host configured by operator (QA first); never fetch a user supplied URL or follow redirects.
  if(u.protocol!=='https:'||u.hostname!==env?.BOOKING_HOST||u.port||!['GET','HEAD'].includes(request.method))return page(404,'Página no encontrada','Revisa la liga.',request.method);
  const landing=/^\/(negocios|salud)\/?$/.exec(u.pathname);
  if(!landing&&u.pathname.startsWith('/salud/'))return page(404,'Temporu Salud','Esta sección todavía no está disponible.',request.method);
  const parsed=parseBookingPath(u.pathname);
  if(!landing&&(!parsed||parsed.category!=='negocios')&&!parseProBookingPath(u.pathname))return page(404,'Página no encontrada','Revisa la liga.',request.method);
  try{
   const upstream=await fetcher(new URL(landing?'/'+landing[1]+'/index.html':'/reservar.html',u.origin),{method:request.method,redirect:'manual',headers:{accept:'text/html'}});
   // Division roots serve their own page; booking paths keep the existing booking shell.
   if(upstream.status!==200||!/^text\/html(?:;|$)/i.test(upstream.headers.get('content-type')||''))return page(503,'Agenda no disponible','Inténtalo de nuevo en un momento.',request.method);
   return new Response(request.method==='HEAD'?null:upstream.body,{status:200,headers:{...headers,'referrer-policy':'strict-origin-when-cross-origin'}});
  }catch{return page(503,'Agenda no disponible','Inténtalo de nuevo en un momento.',request.method);}
 }};
}
export default createRouter();
