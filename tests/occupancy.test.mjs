import test from 'node:test';
import assert from 'node:assert/strict';
import {plannedOccupancy} from '../app/js/occupancy.js';
import {observations} from '../app/js/statistics-observations.js';
import {projectStatistics,statisticsRequest} from '../app/js/statistics-remote.js';
import {renderStatistics,reportFor} from '../app/js/statistics-view.js';
import {statsCsv} from '../app/js/statistics.js';
const today='2026-12-24',date='2026-12-25';
const a=(start,end,extra={})=>({date,staffId:'a',status:'confirmada',start,end,...extra});
const state={business:{id:'biz',plan:'barberia',name:'Salón',hours:Array.from({length:7},(_,dow)=>({dow,closed:dow===0,open:'09:00',close:'12:00'}))},staff:[{id:'a',name:'Ana'},{id:'b',name:'Bea'},{id:'c',name:'C',active:false}],services:[],blocks:[{staffId:'all',kind:'comida',from:'10:00',to:'10:30'},{staffId:'a',kind:'horas',date,from:'10:15',to:'11:00'},{staffId:'b',kind:'dia',date},{staffId:'a',kind:'dia',date:'2026-12-26',example:true}],appointments:[a('08:45','09:15'),a('09:10','09:30'),a('09:30','10:15'),a('11:00','11:30'),a('11:30','12:00',{status:'cancelada'}),a('11:30','12:00',{example:true}),a('09:00','12:00',{staffId:'b'}),a('09:00','12:00',{staffId:'c'})]};
test('capacity subtracts union of recurring and dated blocks, clips and unions bookings',()=>{
 const o=plannedOccupancy(state,today);assert.equal(o.availableMinutes,1620);assert.equal(o.reservedMinutes,90);assert.equal(o.freeMinutes,1530);
 assert.equal(o.byDay[0].availableMinutes,120);assert.equal(o.byDay[0].reservedMinutes,90);assert.equal(o.byDay[2].availableMinutes,0);assert.equal(o.byStaff[0].availableMinutes,870);assert.equal(o.byStaff[1].availableMinutes,750);
 assert.equal(plannedOccupancy(state,today,'b').reservedMinutes,0);assert.equal(plannedOccupancy(state,today,'c').availableMinutes,0);assert.equal(plannedOccupancy(state,today,null,'service'),null);
});
test('no schedule/people yields seven zero days and not a misleading percentage',()=>{
 const o=plannedOccupancy({...state,staff:[]},today);assert.equal(o.availableMinutes,0);assert.equal(o.byDay.length,7);
 const html=renderStatistics({...state,staff:[]},{statsPeriod:'month'},today);assert.match(html,/Sin horario/);assert.doesNotMatch(html,/NaN%/);
});
test('observations need a sample, avoid ties, describe reservation not profit',()=>{
 const empty={count:0,previousCount:0,value:0,previousValue:0,newClients:0,returningClients:0};assert.deepEqual(observations(empty),[]);
 const s={...empty,count:12,previousCount:10,value:1200,previousValue:1000,newClients:2,returningClients:3,services:[{id:'a',label:'Corte',count:6,value:800},{id:'b',label:'Uñas',count:6,value:400}],staff:[{id:'a',label:'A',count:6,value:600},{id:'b',label:'B',count:6,value:600}],occupancy:plannedOccupancy(state,today)};
 const notes=observations(s);assert.equal(notes.length,4);assert.match(notes.join(' '),/aumentó 20%/);assert.match(notes.join(' '),/Corte \(67%/);assert.match(notes.join(' '),/60% de los clientes/);assert.doesNotMatch(notes.join(' '),/Profesional con/);
});
test('remote projection validates date, arithmetic, filters and totals; Solo hides advanced',()=>{
 const req=statisticsRequest(state,{statsPeriod:'month'},'resumen'), r=reportFor(state,{statsPeriod:'month'},today);
 const raw={...r,businessId:'biz',plan:'barberia',period:'month',today,metric:'booking_value_not_payment',currency:'MXN'};
 assert.equal(projectStatistics(raw,req).occupancy.availableMinutes,1620);
 for(const patch of [{freeMinutes:1},{from:today},{byDay:[]},{byStaff:[]}])assert.throws(()=>projectStatistics({...raw,occupancy:{...r.occupancy,...patch}},req));
 assert.throws(()=>projectStatistics({...raw,occupancy:null},req));
 const filtered=statisticsRequest(state,{statsPeriod:'month',statsService:'service'},'resumen');assert.equal(projectStatistics({...raw,occupancy:null},filtered).occupancy,null);
 const solo={...state,business:{...state.business,plan:'solo'}};assert(!('occupancy' in reportFor(solo,{statsPeriod:'month'},today)));assert.doesNotMatch(renderStatistics(solo,{statsPeriod:'month'},today),/Ocupación ·/);
 assert.match(statsCsv(r,'barberia'),/Minutos disponibles/);
 const partial={...state,appointments:Array(1000).fill({})};assert.equal(reportFor(partial,{statsPeriod:'month'},today).occupancy,null);assert.doesNotMatch(renderStatistics(partial,{statsPeriod:'month'},today),/<h3>Observaciones/);
});
