// QA only. Never attach to temporu.com or deploy from main.
import {createRouter} from './index.mjs';
import {fallbackBookingPath,parseBookingPath} from '../../../app/js/booking-routes.js';

const HOST='temporu-booking-router-test.memopelayo.workers.dev';
const dirs=new Set(['/app','/alta','/demo-barberia','/demo-salon','/demo-unas','/precios','/preguntas','/privacidad','/que-incluye','/app/admin']);
const redirect=location=>new Response(null,{status:302,headers:{location,'cache-control':'private, no-store','x-robots-tag':'noindex, nofollow'}});
export default {
  async fetch(request, env) {
    const url=new URL(request.url);
    if (url.protocol!=='https:' || url.hostname!==HOST || url.port) return new Response('Not found',{status:404});
    const pw=env.QA_ACCESS_PASSWORD;
    const expected=pw?'Basic '+btoa('qa:'+pw):'';
    const path=url.pathname;
    const publicRead=['GET','HEAD'].includes(request.method) && (
      parseBookingPath(path)?.category==='negocios'||!!fallbackBookingPath(path)||
      ['/reservar.html','/cita.html','/alta/confirmacion.html','/app/styles.css'].includes(path)||
      /^\/app\/(?:js|assets)\/[A-Za-z0-9_./-]+\.(?:js|mjs|css|woff2|webp|png|svg|jpg|jpeg|ico)$/.test(path)
    );
    if (!publicRead && (!pw || request.headers.get('authorization')!==expected)) return new Response('Temporu QA privado',{status:401,headers:{'www-authenticate':'Basic realm="Temporu QA"','cache-control':'no-store','x-robots-tag':'noindex, nofollow'}});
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
