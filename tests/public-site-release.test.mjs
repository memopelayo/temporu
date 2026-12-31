import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRouter} from '../cloudflare/booking-router/src/index.mjs';
const url=p=>new URL('../'+p,import.meta.url);
const read=p=>readFileSync(url(p),'utf8');
const artwork=[
  {
    "file": "img/salud-01-videoconsulta.webp",
    "sha": "3f1a0bdea6570882b08b71e5826b1c2aac78e39e",
    "width": 940,
    "height": 883
  },
  {
    "file": "img/salud-02-consulta.webp",
    "sha": "7c5ffe44dfe915f95c95cc80401c08b1c0f40ba9",
    "width": 880,
    "height": 857
  },
  {
    "file": "img/salud-03-avisos.webp",
    "sha": "0cc049d4c171f944ecabb3592aef5220580278d5",
    "width": 880,
    "height": 905
  },
  {
    "file": "img/salud-04-consultorio.webp",
    "sha": "c279767d51be4fd8abf64791fd517ead05117f5a",
    "width": 880,
    "height": 908
  }
];
test('division gateway retains approved navigation, assets and legal pages',()=>{
 const home=read('index.html');
 for(const path of ['/negocios','/salud','/app/','/contacto/','/terminos/','/privacidad/'])assert.ok(home.includes('href="'+path+'"'),path);
 for(const name of ['negocios','salud','contacto','terminos','privacidad'])assert(existsSync(url(name+'/index.html')),name);
 assert.match(home,/id="negocios"/);assert.match(home,/id="salud"/);
 assert.match(read('salud/index.html'),/noindex, nofollow/);
 for(const name of ['terminos','privacidad']){const page=read(name+'/index.html');assert.doesNotMatch(page,/ · borrador|Documento en revisión previa/);}
 assert.match(read('sitemap.xml'),/https:\/\/temporu\.com\/negocios\//);assert.doesNotMatch(read('sitemap.xml'),/https:\/\/temporu\.com\/salud\//);
});
test('the four approved Salud illustrations retain their slide IDs and binary content',()=>{
 const home=read('index.html');
 for(const item of artwork){const id=item.file.slice(4,-5),image=readFileSync(url(item.file));
 const sha=createHash('sha1').update('blob '+image.length).update(Buffer.from([0])).update(image).digest('hex');
 assert.equal(sha,item.sha,item.file);
 const article=home.split('data-slide-id="'+id+'"')[1]?.split('</article>')[0];assert(article,id);
 assert.ok(article.includes('src="'+item.file+'" width="'+item.width+'" height="'+item.height+'"'),id);
 assert.match(article,/alt="[^\"]+"/);}
 assert.match(home,/<img class="peek" src="img\/salud-02-consulta\.webp" width="880" height="857" alt="" aria-hidden="true"/);
});
test('router distinguishes division homepages from single- and multi-branch reservations',async()=>{
 const calls=[];const env={BOOKING_HOST:'qa.example.invalid'};
 const r=createRouter({fetcher:async u=>{calls.push(u.pathname);return new Response('<html>fixture</html>',{headers:{'content-type':'text/html'}});}});
 for(const [path,expected] of [['/negocios?utm_source=test','/negocios/index.html'],['/salud/?utm_source=test','/salud/index.html'],['/negocios/barberia-demo','/reservar.html'],['/negocios/barberia-demo/centro','/reservar.html']]){assert.equal((await r.fetch(new Request('https://qa.example.invalid'+path),env)).status,200);assert.equal(calls.at(-1),expected);}
 for(const path of ['/salud/consulta-demo','/negocios/barberia-demo/centro/extra'])assert.equal((await r.fetch(new Request('https://qa.example.invalid'+path),env)).status,404);
 assert.equal(calls.length,4);
});
