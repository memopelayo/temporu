import test from 'node:test';
import assert from 'node:assert/strict';
import {bookingPath,bookingSlugFromLocation,fallbackBookingPath,validBookingSlug} from '../app/js/booking-routes.js';
import {clientBookUrl,clientCitaUrl} from '../app/js/paths.js';
import {slugify} from '../app/js/util.js';
import {createRouter} from '../cloudflare/booking-router/src/index.mjs';
test('one clean business URL with explicit health namespace reserved; legacy flag and appointment URL preserved',()=>{
 assert.equal(clientBookUrl('salon-shamala',{clean:true}),'https://temporu.com/negocios/salon-shamala');
 assert.equal(clientBookUrl('salon-shamala'),'https://temporu.com/negocios/salon-shamala');
 assert.equal(clientBookUrl('salon-shamala',{clean:false}),'https://temporu.com/reservar.html?n=salon-shamala');
 assert.equal(bookingPath('consulta-uno','salud'),'/salud/consulta-uno');
 assert.equal(clientCitaUrl('ABCDEF123456'),'https://temporu.com/cita.html?codigo=ABCDEF123456');
 assert(validBookingSlug(slugify('a'.repeat(39)+' dos')));
});
test('strict path validation; clean path wins over query, salud never falls back to business',()=>{
 assert.equal(bookingSlugFromLocation('/negocios/salon-shamala','?n=other'),'salon-shamala');
 assert.equal(bookingSlugFromLocation('/reservar.html','?n=Salon-Shamala'),'salon-shamala');
 assert.equal(bookingSlugFromLocation('/reservar.html','?n=one&n=two'),null);
 for(const p of ['/salud/salon-shamala','/negocios/a%2Fb','/negocios/abc-','/negocios/foo/bar','/cita.html','/salud/reservar.html']) {
  assert.equal(bookingSlugFromLocation(p,'?n=other'),null);
 }
 assert.equal(fallbackBookingPath('/salon-shamala-abc'),'/reservar.html?n=salon-shamala-abc');
 assert.equal(fallbackBookingPath('/negocios/foo/bar'),'/reservar.html?n=foo&s=bar');
 assert.equal(fallbackBookingPath('/negocios/salon-shamala/'),'/reservar.html?n=salon-shamala');
 for(const p of ['/salud/salon-shamala','/salud','/precios','/terminos','/contacto','/img','/app','/negocios/foo/bar/baz','/foo.js'])assert.equal(fallbackBookingPath(p),null);
});
test('router serves a 200 shell without forwarding query, cookie or authorization',async()=>{
 const calls=[],r=createRouter({fetcher:async(url,opts)=>{calls.push([url.href,opts]);return new Response('<html>shell</html>',{headers:{'content-type':'text/html; charset=utf-8','set-cookie':'should-not-forward'}});}});
 const env={BOOKING_HOST:'qa.example.invalid'};
 const response=await r.fetch(new Request('https://qa.example.invalid/negocios/salon-shamala?n=other',{headers:{cookie:'private',authorization:'private'}}),env);
 assert.equal(response.status,200);assert.equal(await response.text(),'<html>shell</html>');assert.equal(response.headers.get('set-cookie'),null);
 assert.deepEqual(calls,[['https://qa.example.invalid/reservar.html',{method:'GET',redirect:'manual',headers:{accept:'text/html'}}]]);
 for(const url of ['https://qa.example.invalid/salud/salon-shamala','https://qa.example.invalid/negocios/a%2Fb','https://wrong.example/negocios/salon-shamala'])assert.equal((await r.fetch(new Request(url),env)).status,404);
 assert.equal(calls.length,1);
 const root=await r.fetch(new Request('https://qa.example.invalid/negocios/'),env);assert.equal(root.status,200);assert.equal(calls.at(-1)[0],'https://qa.example.invalid/negocios/index.html');
 const salud=await r.fetch(new Request('https://qa.example.invalid/salud'),env);assert.equal(salud.status,200);assert.equal(calls.at(-1)[0],'https://qa.example.invalid/salud/index.html');
});
test('origin errors do not redirect, reflect arbitrary paths or return false success',async()=>{
 const env={BOOKING_HOST:'qa.example.invalid'};
 const r=createRouter({fetcher:async()=>new Response(null,{status:302,headers:{location:'https://foreign.example'}})});
 assert.equal((await r.fetch(new Request('https://qa.example.invalid/negocios/valid'),env)).status,503);
});
