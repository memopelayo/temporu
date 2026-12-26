import test from 'node:test';
import assert from 'node:assert/strict';
import {projectContact,validateContact,renderContacts,mountClientManager} from '../app/js/team/clients-panel.js';
import {createTeamAccess} from '../app/js/team/connection.js';
import {mountAdmin} from '../app/js/team/panel.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const bid=id(1),uid=id(2),member={id:bid,slug:'qa',name:'Negocio',role:'admin',suspended:false};
const raw={id:id(3),team_version:id(4),name:'Persona <img>',whatsapp:'1234567890',freq_weeks:2,notes:'PRIVATE',email:'PRIVATE'};
const contact=projectContact(raw);
test('contact projection copies only allowed contact fields and version',()=>{
 assert.deepEqual(contact,{id:id(3),version:id(4),name:'Persona <img>',phone:'1234567890',freq:2});
 assert.throws(()=>projectContact({...raw,team_version:null}));
 assert(!renderContacts({rows:[contact]}).includes('PRIVATE'));assert(!renderContacts({rows:[contact]}).includes('<img>'));
});
test('editing keeps identity/version, validates names, phone and frequency',()=>{
 assert.deepEqual(validateContact(contact,bid),{bid,id:id(3),expected:id(4),name:'Persona <img>',phone:'1234567890',freq:2});
 assert.deepEqual(validateContact({name:' A ',phone:'',freq:''},bid),{bid,id:null,expected:null,name:'A',phone:'',freq:null});
 for(const bad of [{...contact,name:''},{...contact,phone:'12'},{...contact,freq:53},{...contact,version:null}])assert.throws(()=>validateContact(bad,bid));
});
test('query explicitly scoped to page, read-only prevents edit and new',()=>{
 assert(!renderContacts({rows:[contact],query:'Otra'}).includes('Persona'));
 const html=renderContacts({rows:[contact],readOnly:true,previous:true});assert(!html.includes('data-tc-edit'));assert(!html.includes('data-tc-new'));assert(html.includes('data-tc-prev'));
});
test('save client adapter contract uses existing RPC, CAS, and tenant',async()=>{
 const calls=[],access=createTeamAccess(async()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:raw,error:null};}}));
 await access.saveClient(validateContact(contact,bid));
 assert.deepEqual(calls,[['team_admin_save_client',{p_bid:bid,p_id:id(3),p_expected:id(4),p_name:'Persona <img>',p_phone:'1234567890',p_freq:2}]]);
});
const tick=()=>new Promise(r=>setImmediate(r));
function mockUI(){
 const handlers={},fields={};
 const root={innerHTML:'',querySelector:key=>({value:fields[key]??''}),addEventListener:(k,fn,opts)=>{(handlers[k]??=[]).push({fn,signal:opts?.signal});}};
 const click=async(attr,dataset={})=>{for(const h of [...(handlers.click||[])])if(!h.signal?.aborted)await h.fn({target:{closest:()=>({dataset,hasAttribute:k=>k===attr})}});};
 return {root,fields,click};
}
test('manager edits with exact version, reloads after save and clears data after permission loss',async()=>{
 let granted=true,reads=0,writes=0,back=0,oldDoc=globalThis.document;
 const {root,fields,click}=mockUI();globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>({suspended:false,permissions:[{key:'clients.manage',effective:granted}]}),clients:async()=>{reads++;return [raw];},
 saveClient:async p=>{writes++;assert.equal(p.id,id(3));assert.equal(p.expected,id(4));return {...raw,name:p.name,whatsapp:p.phone,freq_weeks:p.freq,team_version:id(5)};}}};
 try{
  mountClientManager({root,data,member,userId:uid,onBack:()=>back++});await tick();
  assert(root.innerHTML.includes('1234567890'));
  await click('data-tc-edit',{tcEdit:id(3)});assert(root.innerHTML.includes('tc-name'));
  Object.assign(fields,{'#tc-name':'Persona editada','#tc-phone':'1234567890','#tc-freq':'2'});
  await click('data-tc-save');assert.equal(writes,1);assert(root.innerHTML.includes('Cliente guardado'));
  granted=false;await click('data-tc-refresh');assert.equal(reads,2);assert(!root.innerHTML.includes('1234567890'));assert(root.innerHTML.includes('acceso cambió'));
  await click('data-tc-back');assert.equal(back,1);
 }finally{globalThis.document=oldDoc;}
});
test('clients permission independently usable when agenda.view is absent',async()=>{
 const {root,click}=mockUI(),oldDoc=globalThis.document;let reads=0;
 globalThis.document={getElementById:()=>root,addEventListener(){},body:{dataset:{}},querySelector:()=>null,documentElement:{style:{setProperty(){}}}};
 const data={team:{businesses:async()=>[member],permissions:async()=>({suspended:false,permissions:[{key:'clients.manage',effective:true}]}),clients:async()=>{reads++;return [raw];},agenda:async()=>{throw Error('must not read agenda');}}};
 try{
  mountAdmin(data,member,uid);await tick();assert(root.innerHTML.includes('No tienes acceso a la agenda'));
  await click('data-team-manage-clients');await tick();assert.equal(reads,1);assert(root.innerHTML.includes('Cartera de clientes'));
  await click('data-tc-back');await tick();assert(root.innerHTML.includes('No tienes acceso a la agenda'));
 }finally{globalThis.document=oldDoc;}
});
