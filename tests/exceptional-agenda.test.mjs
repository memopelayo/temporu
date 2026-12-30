import test from 'node:test';
import assert from 'node:assert/strict';
import {exceptionalStarts,availableStarts} from '../app/js/team/agenda-editor.js';
import {exceptionalOwnerStaff,staffFree} from '../app/js/availability.js';
import {notificationPanel} from '../app/js/agenda-notifications.js';
const id='11111111-1111-4111-8111-111111111111',date='2026-12-30',now={date,minute:360};
const hours=[{dow:3,closed:false,open:'09:00',close:'18:00'}];
const agenda={business:{hours,read_only:false},staff:[{id,active:true}],blocks:[],appointments:[]};
test('outside hours are explicit, exclude normal times, past times and overlaps',()=>{
 const slots=exceptionalStarts(agenda,date,id,30,'local',now);
 assert.ok(slots.includes(375));assert.ok(!slots.includes(360));assert.ok(!slots.includes(540));assert.ok(slots.includes(1080));
 assert.ok(!availableStarts(agenda,date,id,30,null,now).includes(375));
 assert.deepEqual(exceptionalStarts(agenda,date,id,30,'sincita',now),[360]);
 assert.deepEqual(exceptionalStarts({...agenda,blocks:[{staff_id:id,kind:'dia',date}]},date,id,30,'local',now),[]);
 assert.ok(!exceptionalStarts({...agenda,appointments:[{staff_id:id,date,status:'confirmada',start_min:375,end_min:405}]},date,id,30,'local',now).includes(375));
});
test('owner exceptional availability preserves blocks and public normal hours',()=>{
 const s={business:{hours},staff:[{id,active:true}],blocks:[],appointments:[]};
 assert.equal(exceptionalOwnerStaff(s,id,date,'06:00',30),id);
 assert.equal(staffFree(s,id,date,'06:00',30,null),false);
 assert.equal(exceptionalOwnerStaff(s,id,date,'09:00',30),null);
 assert.equal(exceptionalOwnerStaff({...s,blocks:[{staffId:id,kind:'dia',date}]},id,date,'06:00',30),null);
});
test('supervisor receives a specific outside-hours notification label',()=>{
 const h=notificationPanel({unread:1,items:[{id,kind:'new',outside_hours:true,is_read:false,event_origin:'internal',actor_role:'admin',appointment_date:date,start_min:360}]});
 assert.match(h,/Cita fuera de horario/);
});
