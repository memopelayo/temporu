import test from 'node:test';
import assert from 'node:assert/strict';
import {appointmentTimeEnded,appointmentTimeAttributes,refreshElapsedCards} from '../app/js/agenda-time.js';
import {applyBusinessMedia} from '../app/js/team/business-media.js';
const now={date:'2026-12-29',minute:840};
test('elapsed is visual only and canceled stays distinct',()=>{
 assert.equal(appointmentTimeEnded(now.date,'14:00','confirmada',now),true);
 assert.equal(appointmentTimeEnded(now.date,841,'confirmada',now),false);
 assert.equal(appointmentTimeEnded('2026-12-28',1440,'confirmada',now),true);
 assert.equal(appointmentTimeEnded('2026-12-30',1,'confirmada',now),false);
 assert.equal(appointmentTimeAttributes(now.date,830,'cancelada',now),'');
 assert.match(appointmentTimeAttributes(now.date,840,'confirmada',now),/data-agenda-ended="true"/);
 const el={dataset:{agendaDate:now.date,agendaEnd:'841',status:'confirmada'}};
 refreshElapsedCards({querySelectorAll:()=>[el]},{...now,minute:841});
 assert.deepEqual(el.dataset,{agendaDate:now.date,agendaEnd:'841',status:'confirmada',agendaEnded:'true'});
});
test('agenda startup can proceed when public media never resolves',async()=>{
 const state={business:{id:'a'},appointments:[{id:'kept'}]};
 const result=await applyBusinessMedia(state,{publicState:()=>new Promise(()=>{})},10);
 assert.equal(result,state);assert.equal(result.appointments.length,1);
});
