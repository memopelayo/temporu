import test from 'node:test';
import assert from 'node:assert/strict';
import {staffFree,freeSlots,exceptionalOwnerStaff,professionalHoursAllow} from '../app/js/availability.js';
import {weekForEditor,saveWeeklyHours} from '../app/js/staff-hours.js';
const hours=Array.from({length:7},(_,dow)=>({dow,closed:dow===0,open:'09:00',close:'20:00'}));
const custom=weekForEditor(hours).map(h=>({...h,closed:h.dow===2||h.dow===3,open:'10:00',close:'16:00'}));
const state={business:{hours},staff:[{id:'p',active:true,weeklyHours:custom},{id:'q',active:true}],blocks:[],appointments:[]};
const mon='2027-01-04',tue='2027-01-05';
test('inherit, individual schedules, days off and the entire service duration',()=>{
 assert.equal(staffFree(state,'q',mon,'09:00',60),true);
 assert.equal(staffFree(state,'p',mon,'09:00',60),false);
 assert.equal(staffFree(state,'p',mon,'10:00',60),true);
 assert.equal(staffFree(state,'p',mon,'15:45',30),false);
 assert.equal(staffFree(state,'p',tue,'11:00',30),false);
 assert.equal(freeSlots(state,'any',tue,30,null,new Date('2026-12-30')).some(x=>x.free&&x.staffId==='q'),true);
 assert.equal(professionalHoursAllow(null,mon,0,60),true);
 assert.equal(exceptionalOwnerStaff(state,'p',mon,'21:00',30),null);
});
test('vacation block and appointment overlap still enforced',()=>{
 state.blocks=[{staffId:'p',kind:'dia',date:mon}];assert.equal(staffFree(state,'p',mon,'11:00',30),false);
 state.blocks=[];state.appointments=[{id:'x',staffId:'p',date:mon,start:'11:00',end:'11:30',status:'confirmada'}];assert.equal(staffFree(state,'p',mon,'11:00',30),false);
});
test('conflicts need a single explicit confirmation; cancel does not save',async()=>{
 const calls=[],data={staffWeeklyHoursSave:async p=>{calls.push(p.confirm);return {saved:p.confirm,affected:2,cases:[]};}};
 assert.equal(await saveWeeklyHours(data,'b','p','v',custom,()=>false),null);assert.deepEqual(calls,[false]);
 assert.equal((await saveWeeklyHours(data,'b','p','v',custom,()=>true)).saved,true);assert.deepEqual(calls,[false,false,true]);
});
