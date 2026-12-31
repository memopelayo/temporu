import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getPlan,planPriceLine} from '../app/js/plans.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('commercial candidate describes verified Pro entitlements and launch offer',()=>{
 const p=read('precios/index.html');
 assert.match(p,/Hasta 12 profesionales activos por sucursal/);
 assert.match(p,/Dueño, gerente general y administradores locales/);
 assert.match(p,/Precio de lanzamiento/);assert.match(p,/\$7,900/);assert.match(p,/\$8,900/);assert.match(p,/\$2,500/);assert.match(p,/\$3,000/);assert.match(p,/data-pick-pro/);
 assert.match(p,/\$3,500/);assert.match(p,/\$4,500/);
 for(const path of ['precios/index.html','index.html','negocios/index.html','preguntas/index.html','que-incluye/index.html'])assert.doesNotMatch(read(path),/sin límite|\$5,500/i);
 assert.equal(getPlan('pro').maxStaff,12);
 assert.match(planPriceLine('pro'),/\$8,900.*\$7,900/);
 assert.equal(getPlan('pro').extraLocationPriceLabel,'$3,000');
 assert.equal(getPlan('pro').launchExtraLocationPriceLabel,'$2,500');
 for(const total of ['10,400','11,900','12,900','14,900','15,400','17,900'])assert.ok(p.includes('$'+total));
 assert.equal(planPriceLine('solo'),'Pago anual de $3,500 MXN');
 assert.equal(planPriceLine('barberia'),'Pago anual de $4,500 MXN');
});
test('FAQ structured data and visible answers state current contact and private link rules',()=>{
 const faq=read('preguntas/index.html');
 assert.equal(faq.split('WhatsApp y correo electrónico, sin crear una cuenta.').length-1,2);
 assert.equal(faq.split('La referencia corta no permite abrir la cita.').length-1,2);
});
test('public branch selection supports known valid branch navigation and a retry on service errors',()=>{
 const s=read('app/js/public.js');
 assert.match(s,/locations\.find\(row => row\.local_slug === nested\.local\)/);
 assert.match(s,/if\(locations.length>1\)branchSelectorUrl='\/negocios\/'\+encodeURIComponent\(slug\)/);
 assert.match(s,/data-testid="change-branch"/);
 assert.match(s,/t.hasAttribute\('data-retry-public'\)/);
 assert.match(s,/else if\(locations.length===1\) \{ slug=locations\[0\]\.slug; \}/);
});
test('professional roles do not promise individual accounts or professional login',()=>{
 const home=read('negocios/index.html'),prices=read('precios/index.html'),features=read('que-incluye/index.html'),faq=read('preguntas/index.html');
 assert.doesNotMatch(home,/Consulta su propia agenda/);
 assert.match(home,/Atiende las citas que se le asignan/);
 assert.match(prices,/los profesionales no necesitan una cuenta individual/);
 assert.match(features,/Agenda por profesional sin crearle una cuenta individual/);
 const faqJson=JSON.parse(faq.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
 const graph=faqJson.mainEntity || faqJson['@graph']?.find(x=>x['@type']==='FAQPage')?.mainEntity;
 assert.ok(Array.isArray(graph));
 const entry=graph.find(x=>x.name==='¿Cada profesional necesita una cuenta?');
 assert.ok(entry);
 assert.ok(faq.includes('<summary>'+entry.name+'</summary><p>'+entry.acceptedAnswer.text+'</p>'));
 assert.match(entry.acceptedAnswer.text,/dueño o los administradores autorizados/);
});
test('annual Pro totals correspond to both published base prices and extra branches',()=>{
 const p=read('precios/index.html');
 const plan=getPlan('pro');
 const n=s=>Number(s.replace(/[^0-9]/g,''));
 for(let sites=2;sites<=5;sites++){
  const launch=n(plan.launchPriceLabel)+(sites-2)*n(plan.launchExtraLocationPriceLabel);
  const regular=n(plan.priceLabel)+(sites-2)*n(plan.extraLocationPriceLabel);
  assert.ok(p.includes('$'+launch.toLocaleString('en-US')));
  assert.ok(p.includes('$'+regular.toLocaleString('en-US')));
 }
 assert.match(p,/Confirma las condiciones de renovación al contratar/);
 assert.match(p,/Sin cobro automático/);
});
