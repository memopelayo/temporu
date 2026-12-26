import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseProBookingPath,fallbackBookingPath,bookingSlugFromLocation} from '../app/js/booking-routes.js';
import {createRouter} from '../cloudflare/booking-router/src/index.mjs';
test('Pro canonical, direct and legacy links stay isolated from Salud',async()=>{
 const host='qa.example.invalid',env={BOOKING_HOST:host};
 const router=createRouter({fetcher:async(u)=>{assert.equal(u.pathname,'/reservar.html');return new Response('booking shell',{headers:{'content-type':'text/html'}});}});
 const req=p=>router.fetch(new Request('https://'+host+p),env);
 assert.deepEqual(parseProBookingPath('/negocios/shamala/centro'),{brand:'shamala',local:'centro'});
 assert.deepEqual(parseProBookingPath('/reservar.html','?n=shamala&s=centro'),{brand:'shamala',local:'centro'});
 assert.equal(parseProBookingPath('/reservar.html','?n=shamala&s=centro&s=otro'),null);
 assert.equal(bookingSlugFromLocation('/reservar.html','?n=shamala&s=centro&s=otro'),null);
 assert.equal(parseProBookingPath('/salud/reservar.html','?n=shamala&s=centro'),null);
 assert.equal(fallbackBookingPath('/negocios/shamala/principal'),'/reservar.html?n=shamala&s=principal');
 assert.equal(bookingSlugFromLocation('/negocios/shamala','?n=otro'),'shamala');
 for(const path of ['/negocios/shamala','/negocios/shamala/principal','/negocios/shamala/centro'])assert.equal((await req(path)).status,200);
 for(const path of ['/salud/shamala','/negocios/shamala/%2f','/negocios/shamala/centro/extra'])assert.equal((await req(path)).status,404);
 assert.equal((await router.fetch(new Request('https://temporu.com/negocios/shamala/centro'),env)).status,404);
});
import proEntry from '../cloudflare/booking-router/src/pro-qa-entry.mjs';
test('dedicated Pro QA Worker accepts only its own host',async()=>{
 const env={ASSETS:{fetch:async()=>new Response('fixture',{headers:{'content-type':'text/html'}})}};
 const get=host=>proEntry.fetch(new Request('https://'+host+'/negocios/shamala/centro'),env);
 assert.equal((await get('temporu-pro-test.memopelayo.workers.dev')).status,200);
 assert.equal((await get('temporu-booking-router-test.memopelayo.workers.dev')).status,404);
 assert.equal((await get('temporu.com')).status,404);
});
