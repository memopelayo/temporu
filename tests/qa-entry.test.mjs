import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/booking-router/src/qa-entry.mjs';
const host='https://temporu-booking-router-test.memopelayo.workers.dev';
test('QA serves login and booking shells without HTTP Basic, supports old and canonical links, and reserves Salud',async()=>{
 const calls=[];
 const env={ASSETS:{fetch:async req=>{
   calls.push({url:req.url,auth:req.headers.get('authorization')});
   return new Response(req.method==='HEAD'?null:'<html>booking</html>',{headers:{'content-type':'text/html'}});
 }}};
 const req=(path,auth=false,method='GET')=>new Request(host+path,{method,headers:auth?{authorization:'Basic '+btoa('qa:synthetic-unused')}:{} });
 for(const path of ['/','/app/','/alta/','/app/admin/','/negocios','/negocios/','/salud','/salud/','/terminos/','/contacto/','/privacidad/','/assets/temporu-info.css','/styles.css','/main.js','/img/negocios-01-reservas.webp']){const res=await worker.fetch(req(path,false),env);assert.equal(res.status,200);assert.equal(res.headers.get('www-authenticate'),null);assert.equal(res.headers.get('x-robots-tag'),'noindex, nofollow');}
 for(const path of ['/negocios/salon-qa','/reservar.html?n=salon-qa','/cita.html','/alta/confirmacion.html','/alta/recuperar.html','/app/js/data/config.js','/app/styles.css'])assert.equal((await worker.fetch(req(path,false),env)).status,200);
 const old=await worker.fetch(req('/salon-qa?ignored=1'),env);
 assert.equal(old.status,302);assert.equal(old.headers.get('location'),'/reservar.html?n=salon-qa');
 assert.equal((await worker.fetch(req('/app'),env)).headers.get('location'),'/app/');
 assert.equal((await worker.fetch(req('/contacto'),env)).headers.get('location'),'/contacto/');
 assert.equal((await worker.fetch(req('/salud/salon-qa'),env)).status,404);
 assert.equal((await worker.fetch(req('/negocios/salon-qa'),env)).status,200);
 assert.equal((await worker.fetch(req('/reservar.html?n=salon-qa'),env)).status,200);
 assert.equal((await worker.fetch(req('/',true,'HEAD'),env)).body,null);
 assert.equal((await worker.fetch(req('/salon-qa',true,'POST'),env)).status,405);
 assert(calls.every(c=>c.auth===null));
 assert.equal((await worker.fetch(new Request('https://temporu.com/negocios/salon-qa'),env)).status,404);
});
