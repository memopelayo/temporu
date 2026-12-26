import test from 'node:test';
import assert from 'node:assert/strict';
import {statsRange,calculateStats,hasAdvancedStats,statsCsv} from '../app/js/statistics.js';
import {renderStatistics} from '../app/js/statistics-view.js';
const today='2026-12-24', range={from:'2026-12-01',to:today};
const a=(date,price,extra={})=>({date,price,status:'confirmada',durationMin:60,staffId:'p1',staffName:'Estilista <img>',serviceId:'s1',serviceName:'=SUM(1,1)',clientId:'c1',clientName:'PRIVATE_CLIENT',whatsapp:'PRIVATE_PHONE',code:'PRIVATE_CODE',source:'linea',start:'10:30',...extra});
const rows=[a('2026-11-22',200),a('2026-12-01',400),a('2026-12-10',350,{durationMin:30}),a('2026-12-11',250,{clientId:'c2',staffId:'p2',staffName:'Ana',serviceId:'s2',serviceName:'Uñas',source:'local'}),a('2026-12-12',999,{status:'cancelada'}),a('2026-12-15',9000,{example:true}),a('2026-12-26',600),a('2027-01-02',800)];
test('Solo ranges fixed and advanced date range validates inclusive bound',()=>{
 assert(!hasAdvancedStats('solo'));assert(!hasAdvancedStats('unknown'));assert(hasAdvancedStats('barberia'));assert(hasAdvancedStats('pro'));
 assert.deepEqual(statsRange('solo','week',today),{from:'2026-12-21',to:today});
 assert.deepEqual(statsRange('solo','custom',today,'2026-01-01',today),range);
 assert.deepEqual(statsRange('pro','custom',today,'2026-01-01',today),{from:'2026-01-01',to:today});
 assert.throws(()=>statsRange('pro','custom',today,'2026-02-30',today));
 assert.throws(()=>statsRange('pro','custom',today,'2025-01-01',today));
 assert.throws(()=>statsRange('pro','custom',today,today,'2026-12-01'));
});
test('basic amounts exclude example, cancellation and future, no detail for Solo',()=>{
 const r=calculateStats(rows,'solo',range,today,{staff:'p2'});
 assert.equal(r.value,1000);assert.equal(r.count,3);assert.equal(r.cancelled,1);assert.equal(r.nextValue,600);
 assert.equal(r.average,1000/3);assert(!('staff' in r));assert(!('previousValue' in r));
 assert.throws(()=>statsCsv(r,'solo'));
});
test('Team aggregates stable IDs, previous comparable period, channel and recurrence',()=>{
 const r=calculateStats(rows,'barberia',range,today);
 assert.equal(r.staff[0].value,750);assert.equal(r.services[0].perHour,500);assert.equal(r.previousValue,200);
 assert.equal(r.newClients,1);assert.equal(r.returningClients,1);
 assert.equal(r.channels[0].label,'En línea');assert.equal(r.channels[0].count,2);
 assert.equal(r.days.reduce((n,g)=>n+g.value,0),1000);
 const f=calculateStats(rows,'pro',range,today,{staff:'p2',service:'s2'});
 assert.equal(f.value,250);assert.equal(f.nextValue,0);assert.equal(f.staff.length,1);
});
test('CSV safe aggregate only, no personal client details, guards formulas',()=>{
 const csv=statsCsv(calculateStats(rows,'pro',range,today),'pro');
 assert(csv.startsWith('\ufeff'));assert(csv.includes("'=SUM(1,1)"));assert(!csv.includes('PRIVATE_'));
});
test('view uses plan guard, escape hostile labels, no fabricated social attribution and cap warning',()=>{
 const state={business:{plan:'solo',name:'<script>'},appointments:rows,staff:[],services:[]};
 const ui={statsPeriod:'month'};
 let html=renderStatistics(state,ui,today);
 assert(html.includes('Reportes detallados'));assert(!html.includes('data-stats-export'));assert(!html.includes('stats-staff'));assert(!html.includes('Rendimiento del equipo'));assert(!html.includes('Profesionales con mayor valor'));
 assert(html.includes('1 dic al 24 dic'));assert(!html.includes('2026-12-01 al 2026-12-24'));
 assert(!html.includes('Ocupación histórica pendiente.'));assert(!html.includes('Reporte local sobre la agenda'));assert(!html.includes('Aún no hay citas confirmadas en este periodo.'));
 state.business.plan='barberia';html=renderStatistics(state,ui,today);
 assert(html.includes('data-stats-export'));assert(html.includes('stats-staff'));assert(html.includes('Estilista &lt;img&gt;'));assert(!html.includes('<script>'));assert(!html.includes('PRIVATE_'));assert(html.includes('En línea'));assert(!html.includes('WhatsApp'));
 assert(html.includes('Profesionales con mayor valor'));assert(!html.includes('Rendimiento del equipo'));
 assert(html.includes('1 dic al 24 dic'));assert(html.includes('7 nov al 30 nov'));assert(html.includes('25 dic al 31 dic'));assert(html.includes('25 dic'));
 assert(!html.includes('2026-12-01 al 2026-12-24'));assert(!html.includes('2026-11-07 al 2026-11-30'));assert(!html.includes('2026-12-25 al 2026-12-31'));
 assert(!html.includes('Ocupación histórica pendiente.'));assert(!html.includes('Reporte local sobre la agenda'));assert(!html.includes('Reporte consolidado desde el servidor.'));
 state.appointments=Array(1000).fill(rows[0]);html=renderStatistics(state,ui,today);
 assert(html.includes('datos')||html.includes('historial'));assert(html.includes('data-stats-export disabled'));
});
test('empty period shows a subtle line under the KPI cards',()=>{
 const html=renderStatistics({business:{plan:'barberia',name:'Salón'},appointments:[],staff:[],services:[]},{statsPeriod:'month'},today);
 assert(html.includes('Aún no hay citas confirmadas en este periodo.'));assert(html.includes('1 dic al 24 dic'));
 assert(!html.includes('Ocupación histórica pendiente.'));assert(!html.includes('Reporte local sobre la agenda'));
});
