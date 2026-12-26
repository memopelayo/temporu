import test from 'node:test';
import assert from 'node:assert/strict';
import {projectService,validateService,validatePrice,mayCreateService,renderServices,mountServiceManager} from '../app/js/team/services-panel.js';
import {createTeamAccess} from '../app/js/team/connection.js';
import {mountAdmin} from '../app/js/team/panel.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const bid=id(1),uid=id(2),member={id:bid,slug:'qa',name:'Negocio',role:'admin',suspended:false};
const raw={id:id(3),team_version:id(4),name:'Color <img>',category:'Color',duration_min:90,note:'Nota <script>',icon:'sparkle',active:true,price_mxn:5678,unrelated:'PRIVATE'};
const metadata=new Set(['services.manage']),prices=new Set(['prices.manage']),both=new Set([...metadata,...prices]);
const row=projectService(raw,both),rows=[row,projectService({...raw,id:id(5),name:'Tratamiento',price_mxn:300},both),projectService({...raw,id:id(6),name:'Peinado',active:false},both)];
test('projection does not retain prices when only metadata is granted, even if raw response includes them',()=>{
 assert(!Object.hasOwn(projectService(raw,metadata),'price'));
 assert(!Object.hasOwn(row,'unrelated'));assert.equal(row.price,5678);
 assert.throws(()=>projectService({...raw,team_version:null},both));
 assert.throws(()=>projectService({...raw,price_mxn:-1},both));
 const html=renderServices({rows,perms:metadata});assert(!html.includes('5,678'));assert(!html.includes('5678'));assert(!html.includes('PRIVATE'));assert(!html.includes('<img>'));assert(!html.includes('<script>'));
});
test('permissions separate edit, toggle, price and creation; known read-only denies mutation',()=>{
 const m=renderServices({rows,perms:metadata}),p=renderServices({rows,perms:prices}),b=renderServices({rows,perms:both}),ro=renderServices({rows,perms:both,readOnly:true});
 assert(m.includes('data-tv-edit')&&m.includes('data-tv-toggle')&&!m.includes('data-tv-price=')&&!m.includes('data-tv-new'));
 assert(p.includes('data-tv-price=')&&!p.includes('data-tv-edit')&&!p.includes('data-tv-toggle')&&!p.includes('data-tv-new'));
 assert(b.includes('data-tv-new')&&b.includes('data-tv-price='));
 assert(!ro.includes('data-tv-new')&&!ro.includes('data-tv-edit')&&!ro.includes('data-tv-price=')&&!ro.includes('data-tv-toggle'));
 assert(!renderServices({rows:[row],perms:both}).includes('data-tv-toggle'));
 assert(!mayCreateService(metadata,false));assert(mayCreateService(both,false));
 const edit=renderServices({draft:row,mode:'edit',perms:both});assert(!edit.includes('tv-initial-price'));assert(!edit.includes('5678'));
});
test('creation accepts integer zero price and metadata edit always sends null price',()=>{
 const d={name:' Corte ',category:'General',note:'',duration:'30',icon:'tag',initialPrice:'0'};
 assert.deepEqual(validateService(d,bid),{bid,id:null,expected:null,name:'Corte',category:'General',duration:30,note:'',icon:'tag',initialPrice:0});
 assert.deepEqual(validateService({...row,initialPrice:9999},bid),{bid,id:row.id,expected:row.version,name:row.name,category:row.category,duration:90,note:row.note,icon:row.icon,initialPrice:null});
 for(const x of ['', '-1','2.5','1e3','2147483648'])assert.throws(()=>validateService({...d,initialPrice:x},bid));
 for(const x of ['0','481','30.5'])assert.throws(()=>validateService({...d,duration:x},bid));
 assert.throws(()=>validateService({...d,name:' '},bid));
});
test('price CAS is the prior numeric price, not service version, and cannot use hidden price',()=>{
 assert.deepEqual(validatePrice(row,'1000',bid),{bid,id:row.id,expected:5678,price:1000});
 assert.throws(()=>validatePrice(projectService(raw,metadata),'10',bid));
 assert.throws(()=>validatePrice(row,'',bid));
 assert.throws(()=>validatePrice(row,'10.50',bid));
});
test('all RPCs use the tenant and their distinct exact contracts',async()=>{
 const calls=[],adapter=createTeamAccess(async()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:null,error:null};}}));
 await adapter.services(bid);await adapter.saveService(validateService(row,bid));await adapter.serviceActive({bid,id:row.id,expected:row.version,active:false});await adapter.setPrice(validatePrice(row,'0',bid));
 assert.deepEqual(calls,[['team_admin_services',{p_bid:bid}],['team_admin_save_service',{p_bid:bid,p_id:row.id,p_expected:row.version,p_name:row.name,p_category:row.category,p_duration:90,p_note:row.note,p_icon:'sparkle',p_initial_price:null}],['team_admin_service_active',{p_bid:bid,p_id:row.id,p_expected:row.version,p_active:false}],['team_admin_set_price',{p_bid:bid,p_service:row.id,p_expected:5678,p_price:0}]]);
});
const tick=()=>new Promise(r=>setImmediate(r));
function ui(){
 const handlers={},fields={};const root={innerHTML:'',querySelector:k=>({value:fields[k]??''}),addEventListener:(k,fn,opts)=>{(handlers[k]??=[]).push({fn,signal:opts?.signal});}};
 const click=async(attr,dataset={})=>{for(const h of [...(handlers.click||[])])if(!h.signal?.aborted)await h.fn({target:{closest:()=>({dataset,hasAttribute:k=>k===attr})}});};
 return {root,fields,click};
}
const pr=p=>({suspended:false,permissions:[...p].map(key=>({key,effective:true}))});
test('price mutation refreshes current server price, stale rejection reloads, revoked permission blocks write and clears prices',async()=>{
 const {root,fields,click}=ui();let oldDoc=globalThis.document,granted=both,items=[raw],writes=0;
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(granted),services:async()=>items,setPrice:async p=>{
  writes++;assert.equal(p.bid,bid);
  if(writes===1){assert.equal(p.expected,5678);items=[{...raw,price_mxn:6000,team_version:id(7)}];throw Error('El servicio cambió o no está disponible.');}
  assert.deepEqual(p,{bid,id:row.id,expected:6000,price:7000});items=[{...raw,price_mxn:7000,team_version:id(8)}];return null;
 }}};
 try{
  mountServiceManager({root,data,member,userId:uid,onBack(){}});await tick();
  await click('data-tv-price',{tvPrice:row.id});fields['#tv-price']='7000';await click('data-tv-price-save');
  assert.equal(writes,1);assert(root.innerHTML.includes('El servicio cambió'));assert(root.innerHTML.includes('6,000'));
  await click('data-tv-price',{tvPrice:row.id});await click('data-tv-price-save');
  assert.equal(writes,2);assert(root.innerHTML.includes('Precio actualizado'));assert(root.innerHTML.includes('7,000'));
  await click('data-tv-price',{tvPrice:row.id});fields['#tv-price']='8000';granted=metadata;await click('data-tv-price-save');
  assert.equal(writes,2);assert(root.innerHTML.includes('No tienes permiso'));assert(!root.innerHTML.includes('7,000'));assert(!root.innerHTML.includes('data-tv-price='));
  granted=new Set();await click('data-tv-refresh');assert(root.innerHTML.includes('acceso cambió'));assert(!root.innerHTML.includes('Color'));
 }finally{globalThis.document=oldDoc;}
});
test('metadata edit preserves icon and never sends actual price, then toggle confirms and preserves minimum',async()=>{
 const {root,fields,click}=ui();let oldDoc=globalThis.document,items=[raw,{...raw,id:id(5),name:'Otro'}],writes=0;
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(metadata),services:async()=>items,saveService:async p=>{
  writes++;assert.equal(p.expected,row.version);assert.equal(p.initialPrice,null);assert.equal(p.icon,'sparkle');
  items[0]={...raw,name:p.name,team_version:id(7)};return {id:row.id,name:p.name,active:true,team_version:id(7)};
 },serviceActive:async p=>{writes++;assert.deepEqual(p,{bid,id:row.id,expected:id(7),active:false});items[0]={...items[0],active:false,team_version:id(8)};return {id:row.id,active:false,team_version:id(8)};}}};
 try{
  mountServiceManager({root,data,member,userId:uid,onBack(){}});await tick();
  await click('data-tv-edit',{tvEdit:row.id});Object.assign(fields,{'#tv-name':'Color nuevo','#tv-category':'Color','#tv-duration':'90','#tv-note':'Nota'});
  await click('data-tv-save');assert.equal(writes,1);assert(root.innerHTML.includes('Servicio guardado'));
  await click('data-tv-toggle',{tvToggle:row.id});assert.equal(writes,1);assert(root.innerHTML.includes('ya reservadas se conservan'));
  await click('data-tv-toggle-save');assert.equal(writes,2);assert(root.innerHTML.includes('Servicio oculto'));assert(!root.innerHTML.includes('data-tv-toggle="'+id(5)+'"'));
 }finally{globalThis.document=oldDoc;}
});
test('new service requires both permissions again immediately before submission',async()=>{
 const {root,fields,click}=ui();let oldDoc=globalThis.document,granted=both,writes=0;
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(granted),services:async()=>[],saveService:async()=>{writes++;throw Error('unexpected');}}};
 try{
  mountServiceManager({root,data,member,userId:uid,onBack(){}});await tick();await click('data-tv-new');
  Object.assign(fields,{'#tv-name':'Nuevo','#tv-category':'Color','#tv-duration':'45','#tv-note':'','#tv-initial-price':'500'});
  granted=metadata;await click('data-tv-save');assert.equal(writes,0);assert(!root.innerHTML.includes('data-tv-new'));assert(root.innerHTML.includes('No tienes permiso'));
 }finally{globalThis.document=oldDoc;}
});
test('prices-only access does not read agenda and returns to independent menu',async()=>{
 const {root,click}=ui(),oldDoc=globalThis.document;let reads=0;
 globalThis.document={getElementById:()=>root,addEventListener(){},body:{dataset:{}},querySelector:()=>null,documentElement:{style:{setProperty(){}}}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(prices),services:async()=>{reads++;return [raw];},agenda:async()=>{throw Error('must not read agenda');}}};
 try{
  mountAdmin(data,member,uid);await tick();assert(root.innerHTML.includes('No tienes acceso a la agenda'));
  await click('data-team-manage-services');await tick();assert.equal(reads,1);assert(root.innerHTML.includes('data-tv-price='));assert(!root.innerHTML.includes('data-tv-edit'));
  await click('data-tv-back');await tick();assert(root.innerHTML.includes('No tienes acceso a la agenda'));
 }finally{globalThis.document=oldDoc;}
});
test('successful creation submits both permissions, default icon and initial price; server read-only rejection disables edits',async()=>{
 const {root,fields,click}=ui();let oldDoc=globalThis.document,items=[],writes=0;
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(both),services:async()=>items,saveService:async p=>{
  writes++;
  assert.deepEqual(p,{bid,id:null,expected:null,name:'Manicure',category:'Manos',duration:45,note:'',icon:'sparkle',initialPrice:250});
  items=[{...raw,name:p.name,category:p.category,duration_min:p.duration,note:p.note,price_mxn:p.initialPrice}];
  return {id:row.id,name:p.name,active:true,team_version:row.version};
 },setPrice:async()=>{throw Error('El negocio está en modo consulta.');}}};
 try{
  mountServiceManager({root,data,member,userId:uid,giroId:'unas',onBack(){}});await tick();await click('data-tv-new');
  assert(root.innerHTML.includes('Manos'));
  Object.assign(fields,{'#tv-name':'Manicure','#tv-category':'Manos','#tv-duration':'45','#tv-note':'','#tv-initial-price':'250'});
  await click('data-tv-save');assert.equal(writes,1);assert(root.innerHTML.includes('Servicio guardado'));assert(root.innerHTML.includes('$250'));
  await click('data-tv-price',{tvPrice:row.id});fields['#tv-price']='300';await click('data-tv-price-save');
  assert(root.innerHTML.includes('Modo consulta'));assert(!root.innerHTML.includes('data-tv-price=')&&!root.innerHTML.includes('data-tv-edit')&&!root.innerHTML.includes('data-tv-new'));
 }finally{globalThis.document=oldDoc;}
});
