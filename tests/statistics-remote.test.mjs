import test from 'node:test';
import assert from 'node:assert/strict';
import {statisticsRequest,projectStatistics,createStatisticsLoader} from '../app/js/statistics-remote.js';
import {renderStatistics} from '../app/js/statistics-view.js';
import {createTeamAccess} from '../app/js/team/connection.js';
const day='2026-12-24', state={business:{id:'business-a',name:'Salón',plan:'barberia'},appointments:Array(1000).fill({}),staff:[],services:[]};
const ui={statsPeriod:'custom',statsFrom:'2026-12-01',statsTo:day,statsStaff:'staff-a',statsService:'service-a'};
const request=statisticsRequest(state,ui,'resumen');
function reply(req=request) {
 return {businessId:req.args.bid,plan:req.plan,period:req.args.period,today:day,metric:'booking_value_not_payment',currency:'MXN',range:{from:req.args.from||day,to:req.args.to||day},count:1005,value:87435,average:87,cancelled:1,nextCount:1,nextValue:120,previous:{from:'2026-11-07',to:'2026-11-30'},previousValue:60,previousCount:1,newClients:0,returningClients:1,unidentified:0,staff:[],services:[],days:[],hours:[],channels:[],origins:[],occupancy:null,private:'UNEXPECTED'};
}
test('requests bind to business, filter and screen; dashboard not filtered',()=>{
 assert.equal(request.args.staff,'staff-a'); assert.equal(request.args.from,'2026-12-01');
 const b=statisticsRequest(state,ui,'negocio'); assert.equal(b.args.period,'month');assert.equal(b.args.staff,null);assert.equal(b.args.from,null);assert.notEqual(b.key,request.key);
});
test('response projection rejects mismatched tenant, plan, metric, period and invalid totals',()=>{
 for(const changes of [{businessId:'other'},{plan:'solo'},{period:'today'},{metric:'payment'},{count:'1005'},{value:-1},{range:{from:day,to:day}}])assert.throws(()=>projectStatistics({...reply(),...changes},request));
 const r=projectStatistics(reply(),request); assert.equal(r.count,1005);assert(!('private' in r));
 const solo=statisticsRequest({...state,business:{...state.business,plan:'solo'}},{statsPeriod:'month'},'resumen');
 const basic=projectStatistics(reply(solo),solo);assert(!('staff' in basic));assert(!('previous' in basic));
});
test('online loading and error never display local estimates or export; verified server can export >1000',()=>{
 const loading=renderStatistics(state,ui,day,null);assert(loading.includes('Cargando estadísticas'));assert(!loading.includes('data-stats-export'));
 const failed=renderStatistics(state,ui,day,{status:'error'});assert(failed.includes('Reintentar'));assert(!failed.includes('data-stats-export'));
 const ready=renderStatistics(state,ui,day,{status:'ready',report:projectStatistics(reply(),request)});
 assert(!ready.includes('Reporte consolidado'));assert(!ready.includes('Reporte local sobre la agenda'));assert(!ready.includes('Ocupación histórica pendiente.'));assert(ready.includes('data-stats-export>'));assert(!ready.includes('cifras son parciales'));assert(ready.includes('1 dic al 24 dic'));assert(ready.includes('Profesionales con mayor valor'));
});
test('loader discards stale response on navigation and does not fallback after error',async()=>{
 const waiting=[];let notifications=0;
 const loader=createStatisticsLoader(()=>new Promise((resolve,reject)=>waiting.push({resolve,reject})),()=>notifications++);
 loader.load(request);await Promise.resolve();
 const second=statisticsRequest(state,ui,'negocio');loader.load(second);await Promise.resolve();
 waiting[0].resolve(reply());await new Promise(r=>setImmediate(r));
 assert.equal(notifications,0);assert.equal(loader.get(second).status,'loading');
 waiting[1].reject(Error('offline'));await new Promise(r=>setImmediate(r));
 assert.equal(loader.get(second).status,'error');assert.equal(loader.get(second).report,null);assert.equal(notifications,1);
 loader.clear();assert.equal(loader.get(second),null);
});
test('RPC wrapper passes exact args, uses existing client',async()=>{
 let got;
 const access=createTeamAccess(async()=>({rpc:async(name,args)=>{got={name,args};return{data:reply()};}}));
 await access.bookingStatistics(request.args);
 assert.deepEqual(got,{name:'team_booking_statistics',args:{p_bid:'business-a',p_period:'custom',p_from:'2026-12-01',p_to:day,p_staff:'staff-a',p_service:'service-a'}});
});
