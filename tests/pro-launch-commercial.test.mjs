import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getPlan,planPriceLine} from '../app/js/plans.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('commercial candidate describes verified Pro entitlements without inventing a price',()=>{
 const p=read('precios/index.html');
 assert.match(p,/Hasta 12 profesionales activos por sucursal/);
 assert.match(p,/Dueño, gerente general y administradores locales/);
 assert.match(p,/Por cotizar/);
 assert.match(p,/\$3,500/);assert.match(p,/\$4,500/);
 for(const path of ['precios/index.html','index.html','preguntas/index.html','que-incluye/index.html'])assert.doesNotMatch(read(path),/sin límite|\$5,500|\$7,900/i);
 assert.equal(getPlan('pro').maxStaff,12);
 assert.equal(planPriceLine('pro'),'Precio anual por cotizar');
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