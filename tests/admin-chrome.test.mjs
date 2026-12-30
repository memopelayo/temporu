import test from 'node:test';
import assert from 'node:assert/strict';
import {masterTabFromSearch,masterHref,masterParent,masterTrail,masterBottomNav,masterBreadcrumb} from '../app/js/admin-chrome.js';
test('operator deep links, hierarchy, active tab and safe detail labels',()=>{
 assert.equal(masterTabFromSearch('?tab=sistema'),'sistema');
 assert.equal(masterTabFromSearch('?tab=invalid'),'inicio');
 assert.equal(masterHref('sistema'),'/alta/?tab=sistema');
 assert.equal(masterParent('incidencias'),'sistema');
 assert.deepEqual(masterTrail('incidencias').map(x=>x.id),['inicio','ajustes','sistema','incidencias']);
 assert.deepEqual(masterTrail('detalle').map(x=>x.id),['inicio','negocios','detalle']);
 const nav=masterBottomNav('incidencias',true);
 assert.equal((nav.match(/<a /g)||[]).length,5);
 assert.match(nav,/href="\/alta\/\?tab=ajustes" aria-current="page"/);
 const crumbs=masterBreadcrumb('incidencias',undefined,true);
 assert.match(crumbs,/href="\/alta\/\?tab=sistema" class="admin-crumb-back"/);
 assert.match(masterBreadcrumb('detalle','<script>'),/&lt;script&gt;/);
 assert.doesNotMatch(masterBreadcrumb('detalle','<script>'),/<script>/);
});
