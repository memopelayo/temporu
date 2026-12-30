import test from 'node:test';
import assert from 'node:assert/strict';
import {absencePeriod,eligibleStaff,caseGroup,absenceStep,groupAlternatives} from '../app/js/absence-management.js';
const clock={date:'2026-12-29',minute:720};
const staff=[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C',active:false}];
const c={staff_id:'a',start_date:clock.date,end_date:clock.date,start_min:0,end_min:1440,items:[]};
test('all-day conflict excludes absent professional and inactive staff',()=>{
 assert.deepEqual(eligibleStaff(staff,[c],absencePeriod({period:'today'},clock)).map(s=>s.id),['b']);
 assert.deepEqual(eligibleStaff(staff,[{...c,released_at:'2026-12-29T17:00:00Z'}],absencePeriod({period:'today'},clock)).map(s=>s.id),['a','b']);
});
test('custom nonoverlap stays available; overlapping selection rejected',()=>{
 const partial={...c,start_min:540,end_min:660};
 for(const [start,end,expected] of [['11:00','12:00',['a','b']],['10:00','12:00',['b']]])assert.deepEqual(eligibleStaff(staff,[partial],absencePeriod({period:'custom',from:clock.date,to:clock.date,start,end},clock)).map(s=>s.id),expected);
});
test('active case remains active without affected appointments; released unresolved case pending',()=>{
 assert.equal(caseGroup(c,clock),'active');
 assert.equal(caseGroup({...c,released_at:'yes',items:[{}]},clock),'pending');
 assert.equal(caseGroup({...c,released_at:'yes',items:[{finished_at:'yes'}]},clock),'history');
});
test('progress follows actual resolution state',()=>{
 assert.equal(absenceStep('create'),1);assert.equal(absenceStep('case',{...c,items:[{}]}),2);assert.equal(absenceStep('options'),0);assert.equal(absenceStep('review'),0);assert.equal(absenceStep('item',c,{outcome:'proposal'}),0);assert.equal(absenceStep('item',c,{finished_at:'yes'}),0);
});
test('slots grouped and restricted to chosen branch scope, sorted by time',()=>{
 const base={staff_id:'a',staff_name:'A',business_id:'local',service_id:'service',price:200};
 const rows=[{...base,start_min:600,rank:0},{...base,start_min:540,rank:1},{...base,business_id:'other',start_min:620,rank:2}];
 assert.deepEqual(groupAlternatives(rows,'local','local')[0].slots.map(s=>s.start_min),[540,600]);
 assert.deepEqual(groupAlternatives(rows,'local','other')[0].slots.map(s=>s.start_min),[620]);
});
test('released and finished incidents appear only in compact history bucket',async()=>{
 const {absenceBuckets}=await import('../app/js/absence-management.js');
 const resolved={...c,id:'done',released_at:'2026-12-29T19:02:00Z',items:[{finished_at:'yes'}]};
 const waiting={...c,id:'pending',released_at:'2026-12-29T19:02:00Z',items:[{}]};
 const active={...c,id:'active'};
 const buckets=absenceBuckets([resolved,waiting,active],clock);
 assert.deepEqual(buckets.history.map(x=>x.id),['done']);
 assert.deepEqual(buckets.pending.map(x=>x.id),['pending']);
 assert.deepEqual(buckets.active.map(x=>x.id),['active']);
});

test('automatic suggestions preserve a maximum of three diverse choices',async()=>{const {rankAbsenceChoices,MAX_ABSENCE_OPTIONS}=await import('../app/js/absence-management.js');const base={day:'2026-12-29',service_id:'s',staff_id:'a',business_id:'local',load:0};const rows=[{...base,start_min:600},{...base,start_min:630},{...base,business_id:'other',start_min:600},{...base,start_min:660}];const r=rankAbsenceChoices(rows,'local',600);assert.equal(MAX_ABSENCE_OPTIONS,3);assert.equal(r.length,3);assert.equal(r[2].business_id,'other');});

import {startsInMinutes,nearStartText} from '../app/js/team/agenda-editor.js';
test('near appointment warning uses actual minutes, not past or distant times',()=>{const clock={date:'2026-12-29',minute:960};assert.equal(startsInMinutes(clock.date,'16:15',clock),15);assert.equal(startsInMinutes(clock.date,'16:00',clock),0);assert.equal(startsInMinutes(clock.date,'15:59',clock),null);assert.equal(startsInMinutes(clock.date,'16:16',clock),null);assert.equal(startsInMinutes(clock.date,'',clock),null);assert.match(nearStartText(clock.date,961,clock),/1 minuto/);});


test('a returned professional with an elapsed unanswered link is archived, not urgent or pending',async()=>{
 const {adminDone,elapsedAdmin}=await import('../app/js/absence-management.js');
 const evening={date:'2026-12-29',minute:1205};
 const item={outcome:'proposal',finished_at:null,original:{date:evening.date,start_min:980,end_min:1040},current:{status:'confirmada'},offer:{token:'demo'}};
 assert.equal(elapsedAdmin(item,evening),true);assert.equal(adminDone(item,evening),true);
 assert.equal(caseGroup({...c,released_at:'yes',items:[item]},evening),'history');
 assert.equal(caseGroup({...c,released_at:'yes',items:[{...item,original:{...item.original,end_min:1300}}]},evening),'pending');
 assert.equal(adminDone({...item,outcome:'rescheduled',current:{status:'confirmada',date:'2026-12-30',end_min:600}},evening),false);
});
