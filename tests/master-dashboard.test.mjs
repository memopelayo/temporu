import test from 'node:test';
import assert from 'node:assert/strict';
import {masterDashboardModel,masterKpis,masterPlanMix,masterSystemSummary,masterQueueFrame,masterBusinessMatches,masterFilterBar} from '../app/js/master-dashboard.js';
const rows=[{id:'1',name:'Barbería Atlas',slug:'atlas',plan:'barberia',planStatus:'activo'},{id:'2',name:'Studio Luma',slug:'luma',plan:'solo',planStatus:'consulta'},{id:'3',name:'Negocio Pro',slug:'pro',plan:'pro',planStatus:'activo'},{id:'4',name:'Prueba',slug:'prueba',plan:'pro',planStatus:'activo'}];
const queue={counts:{total:4,active:3,paused:1,renewals:2},pending:[{overdue:false},{overdue:true}],attention:[{}]};
const overview={businesses:[{id:'4',test:true}],system:{incidents:1,mail_pending:2,mail_problem:0}};
test('only real available counts; plan records and test labels explicitly distinct',()=>{
 const m=masterDashboardModel({queue,overview,businesses:rows});
 assert.deepEqual([m.total,m.active,m.renewals,m.overdue,m.knownTests],[4,3,2,1,1]);
 assert.deepEqual(m.plans.map(p=>p.count),[1,1,2]);
 assert.match(masterKpis(m),/Negocios registrados/);
 assert.match(masterPlanMix(m),/4 registros visibles · 1 clasificados como prueba/);
 assert.match(masterSystemSummary(m),/Requiere atención/);
});
test('failed queries are not displayed as zero or healthy',()=>{
 const m=masterDashboardModel();
 assert.equal(m.total,null);assert.equal(m.pending,null);assert.equal(m.system,null);
 assert.match(masterKpis(m),/—/);assert.match(masterSystemSummary(m),/Sin consulta confirmada/);
 assert.match(masterQueueFrame(m,'','','Consulta no disponible'),/Consulta no disponible/);
});
test('search ignores accents, plan and status combine, tests must be marked explicitly',()=>{
 assert(masterBusinessMatches(rows[0],{query:'barberia',plan:'barberia',status:'active'}));
 assert(!masterBusinessMatches(rows[0],{query:'barberia',plan:'solo'}));
 assert(masterBusinessMatches(rows[1],{status:'paused'}));
 assert(!masterBusinessMatches(rows[3],{status:'test'}));assert(masterBusinessMatches(rows[3],{status:'test'},overview.businesses[0]));
 assert(!masterBusinessMatches(rows[0],{focus:'3'}));assert(masterBusinessMatches(rows[2],{focus:'3'}));
 assert.match(masterFilterBar({query:'<x>',plan:'solo',status:'all'},1,4),/&lt;x&gt;/);
});
