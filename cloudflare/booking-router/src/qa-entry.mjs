// QA only. Never attach to temporu.com or deploy from main.
import {createRouter} from './index.mjs';
import {fallbackBookingPath} from '../../../app/js/booking-routes.js';

const QA_HOSTS=new Set(['temporu-booking-router-test.memopelayo.workers.dev','temporu-pro-test.memopelayo.workers.dev']);
const dirs=new Set(['/app','/alta','/demo-barberia','/demo-salon','/demo-unas','/precios','/preguntas','/privacidad','/que-incluye','/app/admin','/terminos','/contacto']);
const redirect=location=>new Response(null,{status:302,headers:{location,'cache-control':'private, no-store','x-robots-tag':'noindex, nofollow'}});
export function createQaEntry(HOST){
 if(!QA_HOSTS.has(HOST))throw Error('Invalid QA host');
 return {
  async fetch(request, env) {
    const url=new URL(request.url);
    if (url.protocol!=='https:' || url.hostname!==HOST || url.port) return new Response('Not found',{status:404});
    // QA serves only static shells. Supabase Auth/RLS still authorize all private data and mutations.
    if (!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed',{status:405});
    let res;
    if (url.pathname==='/negocios'||url.pathname.startsWith('/negocios/')||url.pathname==='/salud'||url.pathname.startsWith('/salud/')) {
      const router=createRouter({fetcher:(input,opts)=>env.ASSETS.fetch(new Request(input,opts))});
      res=await router.fetch(request,{BOOKING_HOST:HOST});
    } else {
      if (dirs.has(url.pathname)) return redirect(url.pathname+'/'+url.search);
      const legacy=fallbackBookingPath(url.pathname);
      if(legacy) return redirect(legacy); // old path, one validated slug; drop arbitrary query
      if (url.pathname.endsWith('/')) url.pathname+='index.html';
      res=await env.ASSETS.fetch(new Request(url,{method:request.method}));
    }
    const headers=new Headers(res.headers);
    headers.set('cache-control','private, no-store');
    headers.set('x-robots-tag','noindex, nofollow');
    return new Response(request.method==='HEAD'?null:res.body,{status:res.status,headers});
  }
 };
}
export default createQaEntry('temporu-booking-router-test.memopelayo.workers.dev');
