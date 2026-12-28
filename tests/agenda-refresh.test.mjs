import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAgendaRefresh,bindAgendaPolling,AGENDA_REFRESH_MS,sameAgenda,refreshButton} from '../app/js/agenda-refresh.js';

test('single flight, manual feedback, and only current snapshots render',async()=>{
 let ctx='agenda:1',resolve,loads=0,applied=[],busy=[],notices=[];
 const controller=createAgendaRefresh({context:()=>ctx,load:()=>{loads++;return new Promise(r=>resolve=r);},apply:v=>applied.push(v),onBusy:v=>busy.push(v),onManual:v=>notices.push(v)});
 const first=controller.run(true);
 assert.equal(controller.busy,true);
 assert.equal(await controller.run(true),false);
 ctx='agenda:2';resolve('stale');
 assert.equal(await first,false);
 assert.deepEqual(applied,[]);
 assert.deepEqual(notices,[]);
 const second=controller.run(true);resolve('fresh');
 assert.equal(await second,true);
 assert.equal(loads,2);assert.deepEqual(applied,['fresh']);assert.deepEqual(notices,[true]);assert.deepEqual(busy,[true,false,true,false]);
});
test('no network while context is blocked; failures keep last data; automatic errors are silent',async()=>{
 let ctx=null,loads=0,applied=0,notices=[];
 const controller=createAgendaRefresh({context:()=>ctx,load:async()=>{loads++;throw Error('offline');},apply:()=>applied++,onManual:v=>notices.push(v)});
 assert.equal(await controller.run(),false);assert.equal(loads,0);
 ctx='agenda';assert.equal(await controller.run(),false);assert.deepEqual(notices,[]);
 assert.equal(await controller.run(true),false);assert.deepEqual(notices,[false]);assert.equal(applied,0);
});
test('poll at 45 seconds only while visible and clean up focus/visibility/interval',()=>{
 const doc=new EventTarget();doc.visibilityState='hidden';
 const win=new EventTarget();let tick,cleared=false,calls=0;
 win.setInterval=(fn,delay)=>{tick=fn;assert.equal(delay,AGENDA_REFRESH_MS);assert.equal(delay,45000);return 7};
 win.clearInterval=id=>{assert.equal(id,7);cleared=true};
 const dispose=bindAgendaPolling({run:()=>calls++},{doc,win});
 tick();win.dispatchEvent(new Event('focus'));assert.equal(calls,0);
 doc.visibilityState='visible';tick();doc.dispatchEvent(new Event('visibilitychange'));assert.equal(calls,2);
 dispose();assert(cleared);win.dispatchEvent(new Event('focus'));assert.equal(calls,2);
 assert(sameAgenda({appointments:[]},{appointments:[]}));
 assert(!sameAgenda({appointments:[]},{appointments:[{id:1}]}));
 assert.match(refreshButton('data-refresh',true),/aria-busy="true" disabled/);
});
