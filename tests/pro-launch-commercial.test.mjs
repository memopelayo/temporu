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
 for(const path of ['precios/index.html','index.html','preguntas/index.html','que-incluye/index.html'])assert.doesNotMatch(read(path),/sin límite|\$5,500/i);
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