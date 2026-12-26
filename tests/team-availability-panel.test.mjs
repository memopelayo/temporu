import test from 'node:test';
import assert from 'node:assert/strict';
import {projectAvailability,cleanHours,validateHours,validateBlock,timeMinute,datePlus,renderAvailability,mountAvailabilityManager} from '../app/js/team/availability-panel.js';
import {availableStarts} from '../app/js/team/agenda-editor.js';
import {createTeamAccess} from '../app/js/team/connection.js';
import {mountAdmin} from '../app/js/team/panel.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const bid=id(1),uid=id(2),member={id:bid,slug:'qa',name:'Negocio',role:'admin',suspended:false},today='2026-12-24',end='2027-01-23';
const stamp='2026-12-24T14:01:00.123456+00:00';
const perms=new Set(['availability.manage']);
const staff=[{id:id(3),name:'Ana <img>',active:true,private:'PRIVATE'},{id:id(4),name:'Berta',active:false}];
const hours=Array.from({length:7},(_,dow)=>({dow,closed:dow===0,open:'09:00',close:'18:00'}));
const rawBlock={id:id(5),team_version:id(6),staff_id:null,kind:'comida',date:null,start_min:840,end_min:900,private:'PRIVATE'};
const raw={updated_at:stamp,hours,staff,blocks:[rawBlock],private:'PRIVATE'};
const record=projectAvailability(raw);
test('projection strips unrelated fields and safely uses existing inactive professional labels',()=>{
 assert.deepEqual(record.blocks[0],{id:id(5),version:id(6),staffId:null,kind:'comida',date:null,start:840,end:900});
 assert.deepEqual(record.staff[0],{id:id(3),name:'Ana <img>',active:true});
 const r=projectAvailability({...raw,blocks:[{...rawBlock,staff_id:id(4)}]});
 assert(renderAvailability({record:r,perms,from:today,to:end,today}).includes('Berta'));
 assert.throws(()=>projectAvailability({...raw,blocks:[{...rawBlock,team_version:null}]}));
 assert.throws(()=>projectAvailability({...raw,blocks:[{...rawBlock,staff_id:id(999)}]}));
});
test('weekly schedule validates seven distinct days, exact timestamp and midnight',()=>{
 assert.equal(timeMinute('24:00'),1440);assert.equal(timeMinute('24:15'),-1);
 assert.equal(datePlus(today,30),end);
 const h=hours.map(x=>x.dow===1?{...x,open:'9:15',close:'24:00'}:x);
 assert.equal(cleanHours(h)[1].open,'09:15');assert.equal(cleanHours(h)[1].close,'24:00');
 assert.deepEqual(validateHours(h,bid,stamp),{bid,expected:stamp,hours:cleanHours(h)});
 assert.throws(()=>cleanHours(hours.slice(1)));
 assert.throws(()=>cleanHours([...hours.slice(1),hours[1]]));
 assert.throws(()=>cleanHours(hours.map(x=>x.dow===1?{...x,open:'24:00'}:x)));
 assert.throws(()=>cleanHours(hours.map(x=>x.dow===1?{...x,close:'08:59'}:x)));
 assert.throws(()=>validateHours(hours,bid,'bad'));
});
test('block validation distinguishes whole-day, recurring and hourly, rejects inactive professionals and past dates',()=>{
 const d={id:id(7),staffId:'all',kind:'horas',date:today,from:'14:00',to:'15:00'};
 assert.deepEqual(validateBlock(d,bid,record.staff,today),{bid,id:id(7),staffId:null,kind:'horas',date:today,start:840,end:900});
 assert.deepEqual(validateBlock({...d,staffId:id(3),kind:'comida'},bid,record.staff,today),{bid,id:id(7),staffId:id(3),kind:'comida',date:null,start:840,end:900});
 assert.deepEqual(validateBlock({...d,kind:'dia'},bid,record.staff,today),{bid,id:id(7),staffId:null,kind:'dia',date:today,start:null,end:null});
 for(const x of [{staffId:id(4)},{date:'2026-12-23'},{date:'2027-02-29'},{to:'14:00'},{kind:'x'}])assert.throws(()=>validateBlock({...d,...x},bid,record.staff,today));
});
test('agenda slots accept end of day as 24:00, never start at 24:00',()=>{
 const agenda={business:{read_only:false,hours:[{dow:4,closed:false,open:'23:00',close:'24:00'}]},staff:[{id:id(3),active:true}],blocks:[],appointments:[]};
 assert.deepEqual(availableStarts(agenda,today,id(3),30,null,{date:today,minute:0}),[1380,1395,1410]);
});
test('renderer disables writes in known read-only, escapes names and shows both recurring and dates',()=>{
 const h=renderAvailability({record,perms,from:today,to:end,today,readOnly:true});
 assert(!h.includes('data-ta-hours'));assert(!h.includes('data-ta-new'));assert(!h.includes('data-ta-remove'));
 assert(h.includes('Todos los días'));
 const block=renderAvailability({record,perms,from:today,to:end,today,mode:'block',draft:{staffId:'all',kind:'dia',date:today,from:'14:00',to:'15:00'}});
 assert(!block.includes('<img>'));assert(!block.includes('PRIVATE'));assert(block.includes('varios días'));assert(!block.includes('id="ta-from"'));assert(!block.includes('Berta'));
});
test('adapters match four existing RPC signatures and use exact CAS',async()=>{
 const calls=[],a=createTeamAccess(async()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:null,error:null};}}));
 await a.availability({bid,from:today,to:end});await a.setHours(validateHours(hours,bid,stamp));await a.addBlock({bid,id:id(7),staffId:null,kind:'dia',date:today,start:null,end:null});await a.removeBlock({bid,id:id(5),expected:id(6)});
 assert.deepEqual(calls,[['team_admin_availability',{p_bid:bid,p_from:today,p_to:end}],['team_admin_set_hours',{p_bid:bid,p_expected:stamp,p_hours:hours}],['team_admin_add_block',{p_bid:bid,p_id:id(7),p_staff:null,p_kind:'dia',p_date:today,p_start:null,p_end:null}],['team_admin_remove_block',{p_bid:bid,p_id:id(5),p_expected:id(6)}]]);
});
const tick=()=>new Promise(r=>setImmediate(r));
function ui(){
 const handlers={},fields={};const root={innerHTML:'',querySelector:k=>Object.hasOwn(fields,k)?{value:fields[k],checked:fields[k]===true}:null,addEventListener:(k,fn,opts)=>{(handlers[k]??=[]).push({fn,signal:opts?.signal});}};
 const click=async(attr,dataset={})=>{for(const h of [...(handlers.click||[])])if(!h.signal?.aborted)await h.fn({target:{closest:()=>({dataset,hasAttribute:k=>k===attr})}});};
 const change=async(id)=>{for(const h of [...(handlers.change||[])])if(!h.signal?.aborted)await h.fn({target:{id}});};
 return {root,fields,click,change};
}
const pr=p=>({suspended:false,permissions:[...p].map(key=>({key,effective:true}))});
test('controller submits hours with exact snapshot, rejects conflicting appointments and reloads',async()=>{
 const {root,fields,click}=ui();let oldDoc=globalThis.document,writes=0,reads=0;
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(perms),availability:async()=>{reads++;return raw;},setHours:async p=>{writes++;assert.equal(p.expected,stamp);assert.equal(p.hours[1].close,'17:00');throw Error('El horario afectaría citas confirmadas. Reagenda primero.');}}};
 try{
  mountAvailabilityManager({root,data,member,userId:uid,now:()=>today,onBack(){}});await tick();
  await click('data-ta-hours');
  for(const h of hours){fields['#ta-closed-'+h.dow]=h.closed;fields['#ta-open-'+h.dow]=h.open;fields['#ta-close-'+h.dow]=h.dow===1?'17:00':h.close;}
  await click('data-ta-hours-save');assert.equal(writes,1);assert.equal(reads,2);assert(root.innerHTML.includes('El horario afectaría citas confirmadas'));
 }finally{globalThis.document=oldDoc;}
});
test('controller creates a block for a future month, reloads corresponding window, confirms removal and rechecks revocation',async()=>{
 const {root,fields,click}=ui();let oldDoc=globalThis.document,granted=perms,blocks=[rawBlock],ranges=[],writes=0;
 globalThis.document={addEventListener(){}};
 const future='2027-02-15';
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(granted),availability:async p=>{ranges.push(p);return {...raw,blocks};},addBlock:async p=>{
  writes++;assert.deepEqual(p,{bid,id:id(7),staffId:id(3),kind:'horas',date:future,start:840,end:900});
  blocks=[rawBlock,{id:id(7),team_version:id(8),staff_id:id(3),kind:'horas',date:future,start_min:840,end_min:900}];return {id:id(7),team_version:id(8)};
 },removeBlock:async p=>{writes++;assert.deepEqual(p,{bid,id:id(7),expected:id(8)});blocks=[rawBlock];return null;}}};
 try{
  mountAvailabilityManager({root,data,member,userId:uid,now:()=>today,newId:()=>id(7),onBack(){}});await tick();
  await click('data-ta-new');Object.assign(fields,{'#ta-staff':id(3),'#ta-kind':'horas','#ta-date':future,'#ta-from':'14:00','#ta-to':'15:00'});
  await click('data-ta-block-save');assert.equal(writes,1);assert.equal(ranges.at(-1).from,future);assert(root.innerHTML.includes('Bloqueo guardado'));
  await click('data-ta-remove',{taRemove:id(7)});assert.equal(writes,1);await click('data-ta-remove-save');assert.equal(writes,2);assert(root.innerHTML.includes('Bloqueo retirado'));
  await click('data-ta-remove',{taRemove:id(5)});granted=new Set();await click('data-ta-remove-save');assert.equal(writes,2);assert(root.innerHTML.includes('acceso cambió'));assert(!root.innerHTML.includes('Todo el equipo'));
 }finally{globalThis.document=oldDoc;}
});
test('kind change retains professional and date, whole-day does not send hidden hours, shows server conflict',async()=>{
 const {root,fields,click,change}=ui();let oldDoc=globalThis.document,writes=0;
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(perms),availability:async()=>raw,addBlock:async p=>{writes++;assert.deepEqual(p,{bid,id:id(7),staffId:id(3),kind:'dia',date:today,start:null,end:null});throw Error('Hay citas confirmadas en ese horario. Reagenda primero.');}}};
 try{
  mountAvailabilityManager({root,data,member,userId:uid,now:()=>today,newId:()=>id(7),onBack(){}});await tick();
  await click('data-ta-new');Object.assign(fields,{'#ta-staff':id(3),'#ta-kind':'dia','#ta-date':today,'#ta-from':'14:00','#ta-to':'15:00'});await change('ta-kind');
  assert(!root.innerHTML.includes('id="ta-from"'));await click('data-ta-block-save');assert.equal(writes,1);assert(root.innerHTML.includes('Hay citas confirmadas'));
 }finally{globalThis.document=oldDoc;}
});
test('access independently without agenda permission, range pagination, mode consultation enforced',async()=>{
 const {root,fields,click}=ui(),oldDoc=globalThis.document;let reads=0;
 globalThis.document={getElementById:()=>root,addEventListener(){},body:{dataset:{}},querySelector:()=>null,documentElement:{style:{setProperty(){}}}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(perms),availability:async p=>{reads++;if(reads===2)assert.equal(p.from,'2027-03-01');return raw;},agenda:async()=>{throw Error('must not read agenda');},removeBlock:async()=>{throw Error('El negocio está en modo consulta.');}}};
 try{
  mountAdmin(data,member,uid);await tick();assert(root.innerHTML.includes('No tienes acceso a la agenda'));
  await click('data-team-manage-availability');await tick();assert.equal(reads,1);assert(root.innerHTML.includes('Horario semanal'));
  fields['#ta-range']='2027-03-01';await click('data-ta-range');assert.equal(reads,2);
  await click('data-ta-remove',{taRemove:id(5)});await click('data-ta-remove-save');assert(root.innerHTML.includes('Modo consulta'));assert(!root.innerHTML.includes('data-ta-new'));
  await click('data-ta-back');await tick();assert(root.innerHTML.includes('No tienes acceso a la agenda'));
 }finally{globalThis.document=oldDoc;}
});
test('successful weekly save normalizes server day order and refreshes new timestamp',async()=>{
 const {root,fields,click}=ui();let oldDoc=globalThis.document,state=raw,writes=0;
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(perms),availability:async()=>state,setHours:async p=>{
  writes++;assert.equal(p.expected,state.updated_at);
  state={...state,hours:[...p.hours].reverse(),updated_at:'2026-12-24T15:00:00.654321+00:00'};
  return {hours:state.hours,updated_at:state.updated_at};
 }}};
 try{
  mountAvailabilityManager({root,data,member,userId:uid,now:()=>today,onBack(){}});await tick();await click('data-ta-hours');
  for(const h of hours){fields['#ta-closed-'+h.dow]=h.closed;fields['#ta-open-'+h.dow]=h.open;fields['#ta-close-'+h.dow]=h.dow===1?'24:00':h.close;}
  await click('data-ta-hours-save');assert.equal(writes,1);assert(root.innerHTML.includes('Horario guardado'));assert(root.innerHTML.includes('09:00 a 24:00'));
  await click('data-ta-hours');await click('data-ta-hours-save');assert.equal(writes,2);
 }finally{globalThis.document=oldDoc;}
});
test('unexpected range data fails closed and cannot be edited',async()=>{
 const {root}=ui(),oldDoc=globalThis.document;
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(perms),availability:async()=>({...raw,blocks:[{...rawBlock,kind:'dia',date:'2027-03-01'}]})}};
 try{
  mountAvailabilityManager({root,data,member,userId:uid,now:()=>today,onBack(){}});await tick();
  assert(root.innerHTML.includes('No se pudo consultar'));assert(!root.innerHTML.includes('data-ta-new'));
 }finally{globalThis.document=oldDoc;}
});
