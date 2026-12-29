import test from 'node:test';
import assert from 'node:assert/strict';
import {agendaProjection,mayBook,mayReschedule} from '../app/js/team/access.js';
import {availableStarts,cityClock,newEditor,moveEditor,renderEditor,validateEditor,validateSavedAppointment,mutationFeedback,clientPageProjection,renderClientPicker} from '../app/js/team/agenda-editor.js';
import {renderAdminAgenda,mountAdmin} from '../app/js/team/panel.js';
import {createTeamAccess} from '../app/js/team/connection.js';
const oldWindow=globalThis.window,oldLocation=globalThis.location;
globalThis.location={href:'https://fixture.invalid/app/'};
globalThis.window={addEventListener(){},removeEventListener(){},setInterval(){return 1},clearInterval(){}};
test.after(()=>{globalThis.window=oldWindow;globalThis.location=oldLocation;});
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const date='2026-12-24',now={date,minute:500},bid=id(1),svc=id(2),staff=id(3),other=id(4),appt=id(5);
const all=new Set(['agenda.view','agenda.manage','clients.manage']),manage=new Set(['agenda.view','agenda.manage']),view=new Set(['agenda.view']);
const member={id:bid,slug:'test',name:'Test',role:'admin',suspended:false};
const raw=()=>({business:{id:bid,name:'Test',giro_id:'salon',read_only:false,hours:[{dow:4,open:'09:10',close:'12:10',closed:false}]},
 services:[{id:svc,name:'Servicio <img>',active:true,duration_min:30,price_mxn:987654,secret:'SECRET'}],
 staff:[{id:staff,name:'A',active:true,color:'#000000'},{id:other,name:'B',active:true}],
 appointments:[{id:appt,date,start_min:565,end_min:595,duration_min:30,client_name:'Cliente',staff_id:staff,staff_name:'A',service_name:'Servicio',status:'confirmada',updated_at:'version',price_mxn:987654,code:'PRIVATE',client_email:'MISSING',whatsapp:'5551234567'}],
 blocks:[{id:id(6),staff_id:null,kind:'comida',date:null,start_min:625,end_min:655}]});
const a=()=>agendaProjection(raw(),bid,date);
test('Mexico City clock is independent of browser timezone',()=>assert.deepEqual(cityClock(new Date('2026-12-25T04:00:00Z')),{date:'2026-12-24',minute:1320}));
test('availability aligned to opening, blocks apply globally and occupied slots by professional',()=>{
 const starts=availableStarts(a(),date,staff,30,null,now);
 assert(starts.includes(595));assert(!starts.includes(550));assert(!starts.includes(565));assert(!starts.includes(610));assert(!starts.includes(625));assert(starts.includes(655));
 assert(availableStarts(a(),date,'any',30,null,now).includes(565));
 assert(availableStarts(a(),date,staff,30,appt,now).includes(565));
 assert(!availableStarts(a(),date,staff,30,appt,{date,minute:565}).includes(565));
});
test('blocked day, closed, inactive or malformed service duration give no slots',()=>{
 const b=a();b.blocks.push({staff_id:staff,kind:'dia',date});assert.deepEqual(availableStarts(b,date,staff,30,null,now),[]);
 b.business.hours[0].closed=true;assert.deepEqual(availableStarts(b,date,'any',30,null,now),[]);
 assert.deepEqual(availableStarts(a(),date,'any',NaN,null,now),[]);
 assert.deepEqual(availableStarts(a(),'2026-02-30',staff,30,null,now),[]);
});
test('booking needs three permissions, reschedule needs two, read-only blocks both',()=>{
 assert(mayBook(all,a()));assert(!mayBook(manage,a()));assert(!mayBook(view,a()));
 assert(mayReschedule(manage,a(),a().appointments[0]));assert(!mayReschedule(view,a(),a().appointments[0]));
 const b=a();b.business.read_only=true;assert(!mayBook(all,b));assert(!mayReschedule(all,b,b.appointments[0]));
});
test('new booking transmits no prices or management codes, exact request identity',()=>{
 const d={...newEditor(a(),date,'local',id(8)),name:' Persona ',phone:'1234567890',email:'fixture@example.invalid',staffId:'any',startMin:'565'};
 assert.deepEqual(validateEditor(d,a(),all,now),{bid,requestId:id(8),name:'Persona',phone:'1234567890',email:'fixture@example.invalid',serviceId:svc,staffId:null,date,startMin:565,source:'local'});
 assert.throws(()=>validateEditor(d,a(),manage,now));
 assert.throws(()=>validateEditor({...d,staffId:staff},a(),all,now));
 assert.throws(()=>validateEditor({...d,phone:'123'},a(),all,now));
 assert.throws(()=>validateEditor({...d,startMin:''},a(),all,now));
});
test('walk-in contact is optional, must be valid if present, and today',()=>{
 const d={...newEditor(a(),date,'sincita',id(8)),name:'Persona',phone:'',startMin:'565'};
 assert.equal(validateEditor({...d,name:''},a(),all,now).name,'Cliente sin cita');
 assert.throws(()=>validateEditor({...d,phone:'123'},a(),all,now));
 assert.equal(validateEditor({...d,phone:'1234567890'},a(),all,now).source,'sincita');
 assert.throws(()=>validateEditor({...d,phone:'1234567890',date:'2026-12-25'},a(),all,now));
});
test('reschedule sends original version and historical duration stays read-only',()=>{
 const x=a();const d={...moveEditor(x,date,x.appointments[0]),startMin:'565'};
 assert.deepEqual(validateEditor(d,x,manage,now),{bid,id:appt,expected:'version',staffId:staff,date,startMin:565});
 assert.throws(()=>validateEditor({...d,staffId:'any'},x,manage,now));
 assert(!renderEditor(d,x,'',now).includes('team-ed-service'));
});
test('projection and render never copy amounts, code, contact data or injected HTML',()=>{
 const x=a(),d=newEditor(x,date,'local',id(9));const html=renderEditor(d,x,'',now);
 for(const secret of ['987654','PRIVATE','MISSING','5551234567','SECRET','<img>']){assert(!JSON.stringify(x).includes(secret)||secret==='<img>');assert(!html.includes(secret));}
 assert(html.includes('&lt;img&gt;'));
 const ui=renderAdminAgenda({member,agenda:x,date,filter:'all',perms:view});
 assert(!ui.includes('data-team-new'));assert(!ui.includes('data-team-move'));
 const manageUI=renderAdminAgenda({member,agenda:x,date,filter:'all',perms:manage});
 assert(manageUI.includes('data-team-move'));assert(!manageUI.includes('data-team-new'));
});
test('same SDK uses exact book and reschedule contracts',async()=>{
 const calls=[],c=createTeamAccess(async()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:{},error:null}}}));
 await c.book({bid,requestId:id(8),name:'Persona',phone:'',serviceId:svc,staffId:null,date,startMin:565});
 await c.reschedule({bid,id:appt,expected:'version',staffId:staff,date,startMin:565});
 assert.deepEqual(calls,[['team_admin_book_contact',{p_bid:bid,p_request:id(8),p_client:null,p_name:'Persona',p_phone:'',p_email:null,p_service:svc,p_staff:null,p_date:date,p_start:565,p_source:'local'}],['team_admin_reschedule',{p_bid:bid,p_id:appt,p_expected:'version',p_staff:staff,p_date:date,p_start:565}]]);
});
test('controller clears agenda and does not read protected data after membership removed',async()=>{
 let revoked=false,reads=0,click;
 const oldDoc=globalThis.document;
 const root={innerHTML:'',addEventListener:(k,f)=>{if(k==='click')click=f;},querySelector:()=>null,querySelectorAll:()=>[]};
 globalThis.document={visibilityState:'visible',getElementById:id=>id==='toast'?{innerHTML:'',hidden:false}:id==='sheetbg'?{hidden:true,addEventListener(){}}:root,body:{dataset:{}},querySelector:()=>null,documentElement:{style:{setProperty(){}}},addEventListener(){}};
 const data={team:{businesses:async()=>revoked?[]:[member],permissions:async()=>({suspended:false,permissions:[...all].map(key=>({key,effective:true}))}),agenda:async(_,wanted)=>{reads++;const r=raw();r.appointments[0].date=wanted;return r;}}};
 const tick=()=>new Promise(r=>setImmediate(r));
 try{
  mountAdmin(data,member,id(9));await tick();
  assert.equal(reads,1);assert(root.innerHTML.includes('Cliente'));revoked=true;
  await click({target:{closest:()=>({dataset:{},hasAttribute:k=>k==='data-team-refresh'})}});await tick();
  assert.equal(reads,1);assert(root.innerHTML.includes('tu acceso cambió'));assert(!root.innerHTML.includes('Cliente'));
 }finally{globalThis.document=oldDoc;}
});
test('controller books target date once and reloads on uncertain response without repeating',async()=>{
 const oldDoc=globalThis.document;
 const handlers={},inputs={},writes=[],reads=[];
 const root={innerHTML:'',addEventListener:(k,f)=>{handlers[k]=f;},querySelector:key=>inputs[key]?{value:inputs[key]}:null};
 globalThis.document={getElementById:()=>root,body:{dataset:{}},querySelector:()=>null,documentElement:{style:{setProperty(){}}},addEventListener(){}};
 const today=cityClock().date, next=new Date(today+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+1);const tomorrow=next.toISOString().slice(0,10);
 const data={team:{businesses:async()=>[member],permissions:async()=>({suspended:false,permissions:[...all].map(key=>({key,effective:true}))}),
 agenda:async(_,wanted)=>{reads.push(wanted);const r=raw();r.appointments=[];r.blocks=[];r.business.hours=[{dow:new Date(wanted+'T00:00:00Z').getUTCDay(),open:'09:10',close:'12:10',closed:false}];return r;},
 book:async args=>{writes.push(args);throw Error('simulated lost response');}}};
 const click=attr=>handlers.click({target:{closest:()=>({dataset:{},hasAttribute:k=>k===attr})}});
 const flush=()=>new Promise(r=>setImmediate(r));
 try{
  mountAdmin(data,member,id(9));await flush();
  assert(root.innerHTML.includes('data-team-new'));
  await click('data-team-new');assert(root.innerHTML.includes('team-ed-date'));
  inputs['#team-ed-name']='Nombre';inputs['#team-ed-phone']='1234567890';inputs['#team-ed-email']='fixture@example.invalid';
  handlers.change({target:{id:'team-ed-date',value:tomorrow}});await flush();
  assert(root.innerHTML.includes('value="Nombre"'));
  inputs['#team-ed-service']=svc;inputs['#team-ed-staff']='any';inputs['#team-ed-start']='550';
  await click('data-team-editor-save');await flush();
  assert.equal(writes.length,1);assert.equal(writes[0].date,tomorrow);assert.equal(writes[0].bid,bid);
  assert.equal(reads.at(-1),tomorrow);assert(root.innerHTML.includes('No se confirmó la cita'));
  await click('data-team-editor-save');assert.equal(writes.length,1);
 }finally{globalThis.document=oldDoc;}
});

test('success requires a matching server response; known conflict explains without leaking raw error',()=>{
 const p={requestId:id(8),date,startMin:565,staffId:staff};
 const r={id:id(8),date,start_min:565,status:'confirmada',staff_id:staff,updated_at:'v'};
 assert.equal(validateSavedAppointment(r,p,'book'),id(8));
 assert.throws(()=>validateSavedAppointment({...r,id:id(9)},p,'book'));
 assert.throws(()=>validateSavedAppointment(null,p,'book'));
 assert.match(mutationFeedback(Error('Ese horario ya no está libre.'),'book'),/ya no está libre/);
 assert(!mutationFeedback(Error('secret details'),'book').includes('secret details'));
});

test('existing client is selected by ID, not duplicate name or phone; no private fields projected',()=>{
 const rows=clientPageProjection([{id:id(9),name:'<Persona>',whatsapp:'1234567890',notes:'PRIVATE',freq_weeks:2}]);
 assert.deepEqual(rows,[{id:id(9),name:'<Persona>',hasPhone:true,last4:'7890'}]);
 assert(!renderClientPicker(rows).includes('1234567890'));assert(!renderClientPicker(rows).includes('<Persona>'));
 const d={...newEditor(a(),date,'local',id(8)),clientId:id(9),clientLabel:'Persona',clientHasPhone:true,email:'fixture@example.invalid',startMin:'565'};
 const payload=validateEditor(d,a(),all,now);
 assert.equal(payload.clientId,id(9));assert.equal(payload.name,null);assert.equal(payload.phone,null);
 assert.equal(validateEditor({...d,source:'sincita',clientHasPhone:false},a(),all,now).source,'sincita');
 assert.throws(()=>validateEditor({...d,clientHasPhone:false},a(),all,now));
 assert.equal(validateEditor({...d,email:''},a(),all,now).email,null);
 assert.throws(()=>validateEditor({...d,email:'bad'},a(),all,now));
 assert.throws(()=>validateEditor(d,a(),manage,now));
 assert.throws(()=>clientPageProjection([{id:'invalid',name:'x',whatsapp:''}]));
});
test('client list pagination and book RPC scoped to business and selected ID',async()=>{
 const calls=[],c=createTeamAccess(async()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:{},error:null}}}));
 await c.clients(bid,id(6));await c.book({bid,requestId:id(8),clientId:id(9),name:null,phone:null,serviceId:svc,staffId:null,date,startMin:565});
 assert.deepEqual(calls[0],['team_admin_clients',{p_bid:bid,p_after:id(6),p_limit:50}]);
 assert.equal(calls[1][1].p_client,id(9));assert.equal(calls[1][1].p_name,null);
});
test('picker checks fresh permission, pages, selects exact ID, clears on revoke',async()=>{
 const oldDoc=globalThis.document,handlers={},inputs={},reads=[];
 const root={innerHTML:'',addEventListener:(k,f)=>{handlers[k]=f;},querySelector:k=>inputs[k]?{value:inputs[k]}:null};
 globalThis.document={getElementById:()=>root,body:{dataset:{}},querySelector:()=>null,documentElement:{style:{setProperty(){}}},addEventListener(){}};
 let granted=true;
 const first=Array.from({length:50},(_,i)=>({id:id(100+i),name:'Cliente '+i,whatsapp:'1234567890'}));
 const data={team:{businesses:async()=>[member],permissions:async()=>({suspended:false,permissions:[...all].map(key=>({key,effective:key!=='clients.manage'||granted}))}),
 agenda:async(_,wanted)=>{const r=raw();r.appointments=[];r.blocks=[];return r;},
 clients:async(b,after)=>{assert.equal(b,bid);reads.push(after);return after?[{id:id(150),name:'Cliente exacto',whatsapp:'9999999999'}]:first;}}};
 const click=(attr,dataset={})=>handlers.click({target:{closest:()=>({dataset,hasAttribute:k=>k===attr})}});
 const flush=()=>new Promise(r=>setImmediate(r));
 try{
  mountAdmin(data,member,id(9));await flush();
  await click('data-team-new');await click('data-team-clients');assert.deepEqual(reads,[null]);assert(!root.innerHTML.includes('1234567890'));
  await click('data-team-clients-next');assert.deepEqual(reads,[null,id(149)]);
  await click('data-team-clients-prev');assert.deepEqual(reads,[null,id(149),null]);
  await click('data-team-clients-next');await click('',{teamClientId:id(150)});
  assert(root.innerHTML.includes('Cliente exacto'));assert(!root.innerHTML.includes('team-ed-name'));
  await click('data-team-client-clear');assert(root.innerHTML.includes('team-ed-name'));
  granted=false;await click('data-team-clients');
  assert(root.innerHTML.includes('acceso cambió'));assert.equal(reads.length,4);
 }finally{globalThis.document=oldDoc;}
});
test('booking search and receipt calls use exact scoped identifiers',async()=>{
 const calls=[],c=createTeamAccess(async()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:{},error:null}}}));
 await c.bookingClientSearch(bid,'Demo 07',id(6));await c.bookingClientContact(bid,id(9));await c.bookingReceipt(bid,id(8));
 assert.deepEqual(calls,[['team_booking_client_search',{p_bid:bid,p_query:'Demo 07',p_after:id(6),p_limit:50}],['team_booking_client_contact',{p_bid:bid,p_client:id(9)}],['team_booking_receipt',{p_bid:bid,p_appointment:id(8)}]]);
 assert.match(renderClientPicker([], '', false,'Demo 07',true),/value="Demo 07"/);
});

test('confirmed Team booking renders receipt, sends once by saved capability, and closes to agenda',async()=>{
 const oldDoc=globalThis.document,handlers={},inputs={},sent=[],writes=[];
 const root={innerHTML:'',addEventListener:(k,f)=>{handlers[k]=f;},querySelector:key=>inputs[key]?{value:inputs[key]}:null,querySelectorAll:()=>[]};
 globalThis.document={getElementById:()=>root,body:{dataset:{}},visibilityState:'visible',querySelector:()=>null,documentElement:{style:{setProperty(){}}},addEventListener(){}};
 const d=new Date(cityClock().date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);const tomorrow=d.toISOString().slice(0,10);
 const data={team:{businesses:async()=>[member],permissions:async()=>({suspended:false,permissions:[...all].map(key=>({key,effective:true}))}),
 agenda:async(_,wanted)=>{const r=raw();r.appointments=[];r.blocks=[];r.business.hours=[{dow:new Date(wanted+'T00:00:00Z').getUTCDay(),open:'09:10',close:'12:10',closed:false}];return r;},
 book:async p=>{writes.push(p);return {id:p.requestId,date:p.date,start_min:p.startMin,end_min:p.startMin+30,status:'confirmada',staff_id:staff,updated_at:'v'};},
 bookingReceipt:async (b,a)=>{assert.equal(b,bid);assert.equal(a,writes[0].requestId);return {id:a,client_name:'Persona',service_name:'Servicio',staff_name:'Profesional',business_name:'Sucursal',date:tomorrow,start_min:550,end_min:580,reference_code:'ABC123',code:'ABCDEF234567',whatsapp:'1234567890',price_mxn:null};}},
 sendCitaConfirmacion:async code=>{sent.push(code);return {sent:true};}};
 const click=attr=>handlers.click({target:{closest:()=>({dataset:{},hasAttribute:k=>k===attr})}});
 const flush=()=>new Promise(r=>setImmediate(r));
 try{
  mountAdmin(data,member,id(9));await flush();await click('data-team-new');
  inputs['#team-ed-name']='Persona';inputs['#team-ed-phone']='1234567890';inputs['#team-ed-email']='fixture@example.invalid';
  handlers.change({target:{id:'team-ed-date',value:tomorrow}});await flush();
  inputs['#team-ed-service']=svc;inputs['#team-ed-staff']='any';inputs['#team-ed-start']='550';
  await click('data-team-editor-save');await flush();await flush();
  assert.equal(writes.length,1);assert.deepEqual(sent,['ABCDEF234567']);assert.match(root.innerHTML,/Cita generada/);assert.match(root.innerHTML,/ABC123/);assert.match(root.innerHTML,/Confirmación enviada por correo/);
  await click('data-team-created-close');await flush();assert.match(root.innerHTML,/data-team-new/);
 }finally{globalThis.document=oldDoc;}
});
test('contact rules for new local and anonymous walk-in bookings',()=>{
 const draft={...newEditor(a(),date,'local',id(8)),name:'Persona',phone:'1234567890',startMin:'565'};
 assert.equal(validateEditor(draft,a(),all,now).email,null);
 assert.throws(()=>validateEditor({...draft,phone:''},a(),all,now));
 assert.throws(()=>validateEditor({...draft,name:''},a(),all,now));
 assert.throws(()=>validateEditor({...draft,email:'invalid'},a(),all,now));
 const walk={...draft,source:'sincita',name:'',phone:'',email:''};
 const saved=validateEditor(walk,a(),all,now);
 assert.equal(saved.name,'Cliente sin cita');assert.equal(saved.phone,'');assert.equal(saved.email,null);
 assert.throws(()=>validateEditor({...walk,phone:'123'},a(),all,now));
});
