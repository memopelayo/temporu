import test from 'node:test';
import assert from 'node:assert/strict';
import {createMfaAccess} from '../app/js/team/mfa.js';
import {mountOwnerTeam,permissionLabels,permittedChange} from '../app/js/team/owner-panel.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const bid=id(1),owner=id(2),admin=id(3),factor=id(4),challenge=id(5);
const reply=data=>({data,error:null});
const pending={id:factor,factor_type:'totp',status:'unverified',friendly_name:'Temporu'};
const verified={...pending,status:'verified'};
function adapter(start=[]){
 let factors=start,current=owner,aal='aal1';const calls=[];
 const auth={getUser:async()=>reply({user:{id:current}}),mfa:{
  listFactors:async()=>reply({all:factors,totp:factors.filter(x=>x.status==='verified')}),
  enroll:async args=>{calls.push(['enroll',args]);factors=[pending];return reply({id:factor,type:'totp',totp:{secret:'ABCDEFGHIJKLMNOP234567',qr_code:'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg"></svg>'}});},
  challenge:async args=>{calls.push(['challenge',args]);return reply({id:challenge});},
  verify:async args=>{calls.push(['verify',args]);factors=[verified];aal='aal2';return reply({user:{id:current},access_token:'TOKEN_NOT_RETURNED'});},
  getAuthenticatorAssuranceLevel:async()=>reply({currentLevel:aal}),
  unenroll:async args=>{calls.push(['unenroll',args]);factors=[];return reply({id:factor});}
 }};
 return {api:createMfaAccess(async()=>({auth})),calls,auth,change:uid=>current=uid};
}
test('native enrollment stores no tokens, projects only safe QR and manual secret, verifies current identity',async()=>{
 const {api,calls}=adapter();const list=await api.list();assert.deepEqual(list,{userId:owner,verified:[],pending:[]});
 const e=await api.enroll(owner);assert.equal(e.id,factor);assert.match(e.qr,/^data:image\/svg\+xml,%3Csvg/);
 assert.equal(await api.verify(owner,factor,'012345',true),true);
 assert.deepEqual(calls,[['enroll',{factorType:'totp',friendlyName:'Temporu',issuer:'Temporu'}],['challenge',{factorId:factor}],['verify',{factorId:factor,challengeId:challenge,code:'012345'}]]);
});
test('existing verified factor never reenrolled or discarded; bad code, wrong identity and pending factor fail closed',async()=>{
 const {api,calls,change}=adapter([verified]);
 await assert.rejects(api.enroll(owner));await assert.rejects(api.discardPending(owner,factor));await assert.rejects(api.verify(owner,factor,'123'));await assert.rejects(api.verify(owner,id(99),'123456'));assert.deepEqual(calls,[]);
 change(id(42));await assert.rejects(api.verify(owner,factor,'123456'));assert.deepEqual(calls,[]);
 const b=adapter([pending]);await assert.rejects(b.api.verify(owner,factor,'123456'));await b.api.discardPending(owner,factor);assert.deepEqual(b.calls,[['unenroll',{factorId:factor}]]);
});
test('verification success without AAL2 or same user is not accepted',async()=>{
 const {api,auth}=adapter([verified]);auth.mfa.getAuthenticatorAssuranceLevel=async()=>reply({currentLevel:'aal1'});
 await assert.rejects(api.verify(owner,factor,'123456'));
});
const member={id:bid,slug:'qa',name:'QA',role:'owner',suspended:false};
const rows=[{user_id:admin,role:'admin',suspended_at:null}];
const flush=()=>new Promise(r=>setImmediate(r));
const grants=new Set(['agenda.view']);
const raw=(g,suspended=false)=>({suspended,permissions:Object.keys(permissionLabels).map(key=>({key,enabled:g.has(key),effective:g.has(key)&&!suspended,expires_at:null}))});
function fixture({existing=true,readOnly=false}={}){
 let listener,values={'#ot-mfa-factor':factor,'#ot-mfa-code':'012345'},granted=new Set(grants),suspended=false,ownerAccess=true,fail=false,uncertain=false,waiter=null;
 const root={isConnected:true,innerHTML:'',contains:()=>true,querySelector:k=>({value:values[k]}),addEventListener:(k,f)=>{listener=f;}};
 const click=(dataset={},attrs=[])=>listener({target:{closest:()=>({dataset,disabled:false,hasAttribute:x=>attrs.includes(x)})}});
 const calls=[],data={team:{businesses:async()=>ownerAccess?[member]:[],administrators:async()=>rows,listInvites:async()=>[],onboardingDraft:async()=>null,permissions:async()=>raw(granted,suspended),
 mfa:{list:async()=>({userId:owner,verified:existing?[{id:factor,name:'Auth <img>',status:'verified'}]:[],pending:[]}),
 enroll:async()=>{calls.push('enroll');return{id:factor,secret:'ABCDEFGHIJKLMNOP234567',qr:null};},
 assertIdentity:async()=>owner,verify:async(...args)=>{calls.push(['verify',...args]);if(waiter)await waiter;if(fail)throw Error('Invalid');return true;}},
 setPermission:async(...a)=>{calls.push(['grant',...a]);if(uncertain)throw Error('Network');a[3]?granted.add(a[2]):granted.delete(a[2]);}}};
 mountOwnerTeam(root,data,bid,{allowNew:!readOnly,readOnly});
 return {root,click,calls,values,fail:()=>fail=true,uncertain:()=>uncertain=true,suspend:()=>suspended=true,grant:k=>granted.add(k),wait:p=>waiter=p,lose:()=>ownerAccess=false};
}
test('owner verified factor must explicitly verify and grant exact target; revocation needs no challenge',async()=>{
 const f=fixture();await flush();await f.click({otSelect:admin});assert.match(f.root.innerHTML,/data-ot-permission="finance.income">Otorgar/);
 await f.click({otPermission:'finance.income'});assert.match(f.root.innerHTML,/Verificar y otorgar/);assert.doesNotMatch(f.root.innerHTML,/<img>/);assert.equal(f.calls.length,0);
 await f.click({},['data-ot-mfa-verify']);assert.deepEqual(f.calls,[['verify',owner,factor,'012345',false],['grant',bid,admin,'finance.income',true,null]]);
 await f.click({otPermission:'finance.income'});await f.click({},['data-ot-confirm']);assert.deepEqual(f.calls.at(-1),['grant',bid,admin,'finance.income',false,null]);
});
test('first use enrollment is explicit, no grant or repeat on cancel, invalid code not sent',async()=>{
 const f=fixture({existing:false});await flush();await f.click({otSelect:admin});await f.click({otPermission:'finance.reports'});assert.equal(f.calls.length,0);
 await f.click({},['data-ot-mfa-enroll']);assert.deepEqual(f.calls,['enroll']);assert.match(f.root.innerHTML,/ABCDEFGHIJKLMNOP234567/);
 f.values['#ot-mfa-code']='1';await f.click({},['data-ot-mfa-verify']);assert.equal(f.calls.length,1);
 await f.click({},['data-ot-mfa-cancel']);assert.doesNotMatch(f.root.innerHTML,/ABCDEFGHIJKLMNOP234567/);
});
test('bad code and changed membership during verify do not grant; navigation prevents pending action',async()=>{
 const f=fixture();await flush();await f.click({otSelect:admin});await f.click({otPermission:'finance.reports'});f.fail();await f.click({},['data-ot-mfa-verify']);assert.equal(f.calls.length,1);assert.match(f.root.innerHTML,/No se confirmó el código/);
 const g=fixture();await flush();await g.click({otSelect:admin});await g.click({otPermission:'finance.reports'});let done;g.wait(new Promise(r=>done=r));const p=g.click({},['data-ot-mfa-verify']);await flush();g.root.isConnected=false;done();await p;assert.equal(g.calls.length,1);
 const h=fixture();await flush();await h.click({otSelect:admin});await h.click({otPermission:'finance.reports'});let finish;h.wait(new Promise(r=>finish=r));const q=h.click({},['data-ot-mfa-verify']);await flush();h.suspend();finish();await q;assert.equal(h.calls.length,1);assert.match(h.root.innerHTML,/No se confirmó el permiso/);
});
test('uncertain grant is not retried; read-only can revoke but not grant',async()=>{
 const f=fixture();await flush();await f.click({otSelect:admin});await f.click({otPermission:'finance.reports'});f.uncertain();await f.click({},['data-ot-mfa-verify']);assert.equal(f.calls.length,2);assert.match(f.root.innerHTML,/No se confirmó el permiso/);assert.doesNotMatch(f.root.innerHTML,/data-ot-mfa-verify/);
 assert(!permittedChange({key:'finance.reports',enabled:false},true,true));assert(permittedChange({key:'finance.reports',enabled:true},true,true));
});
