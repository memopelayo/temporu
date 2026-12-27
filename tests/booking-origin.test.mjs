import test from 'node:test';
import assert from 'node:assert/strict';
import {detectBookingOrigin,normalizeBookingOrigin,ORIGIN_DISCLOSURE} from '../app/js/booking-origin.js';
import {calculateStats,statsCsv} from '../app/js/statistics.js';
import {renderStatistics} from '../app/js/statistics-view.js';
import {appointmentFromRow} from '../app/js/data/map.js';
test('detects only recognized browser referrer host families, not path or query',()=>{
 const cases=[['https://l.instagram.com/?x=private','instagram'],['https://www.facebook.com/','facebook'],['https://messenger.com','messenger'],['https://m.me/','messenger'],['https://wa.me/12345','whatsapp'],['https://web.whatsapp.com/','whatsapp'],['https://www.google.com.mx','google'],['https://maps.app.goo.gl/xyz','google'],['https://notgoogle.com/?fake=instagram.com','unknown'],['https://instagram.com.evil.invalid/','unknown'],['https://evil.invalid/instagram.com','unknown'],['android-app://com.whatsapp','unknown'],['https://user:pass@instagram.com','unknown'],['https://temporu.com/','unknown'],['', 'unknown'],[undefined,'unknown']];
 for(const [r,expected] of cases)assert.equal(detectBookingOrigin(r),expected,r);
 assert.equal(normalizeBookingOrigin('https://wa.me/privado'),'unknown');
});
const today='2026-12-24',range={from:today,to:today};
const booking=(source,origin,status='confirmada',example=false)=>({source,bookingOrigin:origin,date:today,status,example,price:100,durationMin:30,staffId:'p',serviceId:'s',staffName:'P',serviceName:'S',start:'10:00'});
const appointments=[booking('linea','whatsapp'),booking('linea','instagram'),booking('linea','unknown'),booking('linea',undefined),booking('local','facebook'),booking('linea','google','cancelada'),booking('linea','google','confirmada',true)];
test('origin only groups non-example confirmed online reservations, legacy goes unknown',()=>{
 const report=calculateStats(appointments,'barberia',range,today);
 assert.equal(report.origins.reduce((n,g)=>n+g.count,0),4);
 assert.equal(report.origins.find(g=>g.id==='unknown').count,2);
 assert(!report.origins.some(g=>['google','facebook'].includes(g.id)));
 assert(!('origins' in calculateStats(appointments,'solo',range,today)));
 assert(statsCsv(report,'barberia').includes('Origen detectado'));
});
test('owner card displays denominator and disclosure only for Team/Pro',()=>{
 const state={business:{id:'b',name:'Salón',plan:'barberia'},appointments,staff:[],services:[]};
 const v=renderStatistics(state,{statsPeriod:'today'},today);
 assert(v.includes('4 citas confirmadas en línea'));assert(v.includes('2 · 50%'));assert(v.includes(ORIGIN_DISCLOSURE));
 state.business.plan='solo';assert(!renderStatistics(state,{statsPeriod:'today'},today).includes('Origen de las reservaciones'));
});
test('owner reads persisted category, legacy rows default to unknown',()=>{
 const row={id:'a',start_min:600,end_min:630,booking_origin:'instagram'};
 assert.equal(appointmentFromRow(row).bookingOrigin,'instagram');
 delete row.booking_origin;assert.equal(appointmentFromRow(row).bookingOrigin,'unknown');
});
