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
 assert.equal((nav.match(/<a /g)||[]).length,6);
 assert.match(nav,/Leads/);
 assert.match(nav,/href="\/alta\/\?tab=ajustes" aria-current="page"/);
 const crumbs=masterBreadcrumb('incidencias',undefined,true);
 assert.match(crumbs,/href="\/alta\/\?tab=sistema" class="admin-crumb-back"/);
 assert.match(masterBreadcrumb('detalle','<script>'),/&lt;script&gt;/);
 assert.doesNotMatch(masterBreadcrumb('detalle','<script>'),/<script>/);
});

import {ADMIN_THEMES,ADMIN_THEME_KEY,getAdminTheme,applyAdminTheme,setAdminTheme,renderAdminAppearance} from '../app/js/admin-chrome.js';
test('three admin-only themes, default burgundy and persistence in browser',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const body={dataset:{}};
 assert.equal(ADMIN_THEMES.length,3);assert.equal(applyAdminTheme(body,storage),'burgundy');
 assert.equal(body.dataset.adminTheme,'burgundy');
 assert.equal(setAdminTheme('graphite',body,storage),true);
 assert.equal(values.get(ADMIN_THEME_KEY),'graphite');
 assert.equal(applyAdminTheme({dataset:{}},storage),'graphite');
 assert.equal(setAdminTheme('invalid',body,storage),false);
 assert.equal(body.dataset.adminTheme,'graphite');
 assert.equal(setAdminTheme('petrol',body,storage),true);
 assert.match(renderAdminAppearance(),/name="admin-theme" value="petrol" checked/);
 assert.equal(setAdminTheme('burgundy',body,storage),true);
});
