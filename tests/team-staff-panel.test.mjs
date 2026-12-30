import test from 'node:test';
import assert from 'node:assert/strict';
import {projectStaff,validateStaff,renderStaff,mayViewStaff,maySetStaffActive,mountStaffManager} from '../app/js/team/staff-panel.js';
import {createTeamAccess} from '../app/js/team/connection.js';
import {mountAdmin} from '../app/js/team/panel.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const bid=id(1),uid=id(2),member={id:bid,slug:'qa',name:'Negocio',role:'admin',suspended:false};
const raw={id:id(3),team_version:id(4),name:'Ana <img>',role:'Estilista',color:'#112233',active:true,private:'PRIVATE'};
const rows=[projectStaff(raw),projectStaff({...raw,id:id(5),name:'Berta'}),projectStaff({...raw,id:id(6),name:'Clara',active:false})];
const manage=new Set(['professionals.manage']),disable=new Set(['professionals.disable']),both=new Set([...manage,...disable]);
test('projection excludes unrelated fields, escapes display and rejects invalid identities',()=>{
 assert.deepEqual(rows[0],{id:id(3),version:id(4),name:'Ana <img>',role:'Estilista',color:'#112233',active:true});
 assert.throws(()=>projectStaff({...raw,team_version:null}));
 assert.equal(projectStaff({...raw,color:'red;display:none'}).color,null);
 const html=renderStaff({rows,perms:both});assert(!html.includes('PRIVATE'));assert(!html.includes('<img>'));
});
test('independent permissions and explicit read only',()=>{
 const m=renderStaff({rows,perms:manage}),d=renderStaff({rows,perms:disable}),ro=renderStaff({rows,perms:both,readOnly:true});
 assert(m.includes('data-ts-new')&&m.includes('Editar')&&m.includes('Activar')&&!m.includes('Desactivar'));
 assert(!d.includes('data-ts-new')&&!d.includes('Editar')&&!d.includes('>Activar<')&&d.includes('Desactivar'));
 assert(!ro.includes('data-ts-new')&&!ro.includes('data-ts-edit')&&!ro.includes('data-ts-toggle'));
 assert(!maySetStaffActive(both,false,rows[0],false,1));assert(mayViewStaff(disable));assert(!mayViewStaff(new Set()));
});
test('validation preserves version and validates new profiles',()=>{
 assert.deepEqual(validateStaff(rows[0],bid),{bid,id:id(3),expected:id(4),name:'Ana <img>',role:'Estilista',color:'#112233'});
 assert.deepEqual(validateStaff({name:' Ana ',role:' Estilista ',color:null},bid),{bid,id:null,expected:null,name:'Ana',role:'Estilista',color:null});
 for(const bad of [{...rows[0],name:''},{...rows[0],role:'x'.repeat(81)},{...rows[0],color:'red'},{...rows[0],version:null}])assert.throws(()=>validateStaff(bad,bid));
});
test('RPC adapters scope all operations to tenant and send expected version',async()=>{
 const calls=[],access=createTeamAccess(async()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:raw,error:null};}}));
 await access.staff(bid);await access.saveStaff(validateStaff(rows[0],bid));await access.staffActive({bid,id:id(3),expected:id(4),active:false});
 assert.deepEqual(calls,[['team_admin_staff',{p_bid:bid}],['team_admin_save_staff',{p_bid:bid,p_id:id(3),p_expected:id(4),p_name:'Ana <img>',p_role:'Estilista',p_color:'#112233'}],['team_admin_staff_active',{p_bid:bid,p_id:id(3),p_expected:id(4),p_active:false}]]);
});
const tick=()=>new Promise(r=>setImmediate(r));
function ui(){
 const handlers={},fields={};const root={innerHTML:'',querySelector:k=>({value:fields[k]??'',checked:!!fields[k]}),addEventListener:(k,fn,opts)=>{(handlers[k]??=[]).push({fn,signal:opts?.signal});}};
 const click=async(attr,dataset={})=>{for(const h of [...(handlers.click||[])])if(!h.signal?.aborted)await h.fn({target:{closest:()=>({dataset,hasAttribute:k=>k===attr})}});};
 return {root,fields,click};
}
const permissionResponse=p=>({suspended:false,permissions:[...p].map(key=>({key,effective:true}))});
const staffRaw=[raw,{...raw,id:id(5),name:'Berta'}];
test('controller confirms deactivation, honors rejection and rechecks revoked permission',async()=>{
 let granted=both,writes=0,oldDoc=globalThis.document;const {root,click}=ui();
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>permissionResponse(granted),staff:async()=>staffRaw,staffActive:async p=>{writes++;assert.deepEqual(p,{bid,id:id(3),expected:id(4),active:false});throw Error('Conserva al menos un profesional activo y reasigna primero sus citas de hoy o futuras.');}}};
 try{
  mountStaffManager({root,data,member,userId:uid,onBack(){}});await tick();
  await click('data-ts-toggle',{tsToggle:id(3)});assert.equal(writes,0);assert(root.innerHTML.includes('citas anteriores se conservan'));
  await click('data-ts-confirm');assert.equal(writes,1);assert(root.innerHTML.includes('reasigna primero'));
  await click('data-ts-toggle',{tsToggle:id(3)});granted=manage;await click('data-ts-confirm');assert.equal(writes,1);assert(root.innerHTML.includes('No tienes permiso'));
  granted=new Set();await click('data-ts-refresh');assert(!root.innerHTML.includes('Berta'));assert(root.innerHTML.includes('acceso cambió'));
 }finally{globalThis.document=oldDoc;}
});
test('controller saves and refreshes exact version with no auth account',async()=>{
 const {root,fields,click}=ui();let oldDoc=globalThis.document,writes=0,items=staffRaw;
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>permissionResponse(manage),staff:async()=>items,saveStaff:async p=>{
  writes++;assert.deepEqual(p,{bid,id:id(3),expected:id(4),name:'Ana editada',role:'Estilista',color:'#aabbcc'});
  const updated={...raw,name:p.name,role:p.role,color:p.color,team_version:id(7)};items=[updated,items[1]];return updated;
 }}};
 try{
  mountStaffManager({root,data,member,userId:uid,onBack(){}});await tick();
  await click('data-ts-edit',{tsEdit:id(3)});assert(root.innerHTML.includes('no una cuenta de acceso'));
  Object.assign(fields,{'#ts-name':'Ana editada','#ts-role':'Estilista','#ts-use-color':true,'#ts-color':'#aabbcc'});
  await click('data-ts-save');assert.equal(writes,1);assert(root.innerHTML.includes('Profesional guardado'));assert(root.innerHTML.includes('Ana editada'));
 }finally{globalThis.document=oldDoc;}
});
test('staff-only admin can enter module without reading agenda',async()=>{
 const {root,click}=ui(),oldDoc=globalThis.document,oldWindow=globalThis.window,oldLocation=globalThis.location;let reads=0;
 globalThis.location={href:"https://qa.example.invalid/app/"};
 globalThis.window={addEventListener(){},removeEventListener(){},setInterval(){return 1;},clearInterval(){}};
 globalThis.document={getElementById:()=>root,addEventListener(){},body:{dataset:{}},querySelector:()=>null,documentElement:{style:{setProperty(){}}}};
 const data={team:{businesses:async()=>[member],permissions:async()=>permissionResponse(disable),staff:async()=>{reads++;return staffRaw;},agenda:async()=>{throw Error('must not read agenda');}}};
 try{
  mountAdmin(data,member,uid);await tick();assert(root.innerHTML.includes('No tienes acceso a la agenda'));
  await click('data-team-manage-staff');await tick();assert.equal(reads,1);assert(root.innerHTML.includes('Profesionales'));assert(!root.innerHTML.includes('data-ts-edit'));
  await click('data-ts-back');await tick();assert(root.innerHTML.includes('No tienes acceso a la agenda'));
 }finally{globalThis.document=oldDoc;globalThis.window=oldWindow;globalThis.location=oldLocation;}
});

