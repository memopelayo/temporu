import {parseBookingPath,parseProBookingPath} from '../../../app/js/booking-routes.js';
const headers={'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow','x-content-type-options':'nosniff'};
const page=(status,title,message,method)=>new Response(method==='HEAD'?null:'<!doctype html><html lang="es-MX"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+' · Temporu</title><h1>'+title+'</h1><p>'+message+'</p><a href="/">Volver a Temporu</a></html>',{status,headers});
export function createRouter({fetcher=fetch}={}){
 return {async fetch(request,env){
  const u=new URL(request.url);
  // Fixed host configured by operator (QA first); never fetch a user supplied URL or follow redirects.
  if(u.protocol!=='https:'||u.hostname!==env?.BOOKING_HOST||u.port||!['GET','HEAD'].includes(request.method))return page(404,'Página no encontrada','Revisa la liga.',request.method);
  if(u.pathname==='/salud'||u.pathname.startsWith('/salud/'))return page(404,'Temporu Salud','Esta sección todavía no está disponible.',request.method);
  if(u.pathname==='/negocios'||u.pathname==='/negocios/')return new Response(null,{status:302,headers:{location:'/', 'cache-control':'no-store'}});
  const parsed=parseBookingPath(u.pathname);
  if((!parsed||parsed.category!=='negocios')&&!parseProBookingPath(u.pathname))return page(404,'Página no encontrada','Revisa la liga.',request.method);
  try{
   const upstream=await fetcher(new URL('/reservar.html',u.origin),{method:request.method,redirect:'manual',headers:{accept:'text/html'}});
   // A route serves the same static shell, not a redirect. URL and original referrer remain in browser.
   if(upstream.status!==200||!/^text\/html(?:;|$)/i.test(upstream.headers.get('content-type')||''))return page(503,'Agenda no disponible','Inténtalo de nuevo en un momento.',request.method);
   return new Response(request.method==='HEAD'?null:upstream.body,{status:200,headers:{...headers,'referrer-policy':'strict-origin-when-cross-origin'}});
  }catch{return page(503,'Agenda no disponible','Inténtalo de nuevo en un momento.',request.method);}
 }};
}
export default createRouter();
