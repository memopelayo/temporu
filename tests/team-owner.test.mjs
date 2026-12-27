import test from 'node:test';
import assert from 'node:assert/strict';
import { rosterProjection, permissionProjection, permittedChange, permissionLabels, renderOwnerTeam, mountOwnerTeam } from '../app/js/team/owner-panel.js';
import { createTeamAccess } from '../app/js/team/connection.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const bid=id(1),admin=id(2),invite=id(3);
const member={id:bid,slug:'fixture',name:'Fixture',role:'owner',suspended:false};
const rows=[{user_id:admin,role:'admin',suspended_at:null}];
const invites=[{id:invite,name:'Persona <img src=x>',email:'fixture@example.invalid',status:'accepted',accepted_by:admin}];
const raw=()=>({suspended:false,permissions:Object.keys(permissionLabels).map(key=>({key,enabled:key==='agenda.view',effective:key==='agenda.view',expires_at:null}))});
const opts={allowNew:true,readOnly:false};
test('roster derives only actual administrator memberships; invitation history is not access',()=>{
 assert.deepEqual(rosterProjection([],invites),[]);
 assert.equal(rosterProjection(rows,invites)[0].name,invites[0].name);
 assert.throws(()=>rosterProjection([{...rows[0],role:'owner'}],invites));
 assert.throws(()=>rosterProjection([...rows,...rows],invites));
});
test('catalog validates all 12 server permissions, rejects malformed or duplicate entries',()=>{
 assert.equal(permissionProjection(raw()).permissions.length,12);
 assert.throws(()=>permissionProjection({...raw(),permissions:raw().permissions.slice(1)}));
 assert.throws(()=>permissionProjection({...raw(),permissions:[...raw().permissions,raw().permissions[0]]}));
});
test('revocation available in consultation; grant financial requires missing MFA UI',()=>{
 assert(permittedChange({key:'finance.income',enabled:true},true));
 assert(!permittedChange({key:'finance.income',enabled:false},false));
 assert(!permittedChange({key:'agenda.manage',enabled:false},true));
 assert(permittedChange({key:'agenda.manage',enabled:false},false));
});
test('renderer escapes contact data, distinguishes suspended or ineffective grants, no invite on inactive plan',()=>{
 const roster=rosterProjection(rows,invites),permissions=permissionProjection(raw());
 const html=renderOwnerTeam({roster,invites,selected:admin,permissions,...opts});
 assert(!html.includes('<img src=x>'));
 assert(html.includes('&lt;img src=x&gt;'));
 assert.match(html,/data-ot-permission="finance.income" disabled/);
 assert.match(html,/data-ot-permission="agenda.view">Revocar/);
 assert(html.includes('Team admite un administrador') || html.includes('Enviar invitación') || html.includes('Copiar liga'));
 assert(!html.includes('El envío de correo aún no está habilitado'));
 const inactive=renderOwnerTeam({roster,invites,selected:admin,permissions,allowNew:false,readOnly:true});
 assert(!inactive.includes('data-ot-create'));
 assert.match(inactive,/data-ot-permission="agenda.manage" disabled/);
});
test('connection uses only selected business, admin role and exact server RPC arguments',async()=>{
 const calls=[];
 const q={select(cols){calls.push(cols);return q},eq(k,v){calls.push([k,v]);return q},then(resolve){return Promise.resolve({data:rows,error:null}).then(resolve)}};
 const a=createTeamAccess(async()=>({from(name){calls.push(name);return q},rpc:async(name,args)=>{calls.push([name,args]);return {data:null,error:null}}}));
 await a.administrators(bid);
 await a.setPermission(bid,admin,'agenda.manage',true);
 await a.suspend(bid,admin,true);
 await a.createInvite(bid,'fixture@example.invalid','Fixture');
 await a.revokeInvite(bid,invite);
 await a.removeAdmin(bid,admin);
 assert.deepEqual(calls,['business_members','user_id,role,suspended_at',['business_id',bid],['role','admin'],
  ['team_set_permission',{p_bid:bid,p_admin:admin,p_permission:'agenda.manage',p_enabled:true,p_expires_at:null}],
  ['team_set_suspension',{p_bid:bid,p_admin:admin,p_suspended:true}],
  ['team_create_invite',{p_bid:bid,p_email:'fixture@example.invalid',p_name:'Fixture',p_permissions:[]}],
  ['team_revoke_invite',{p_bid:bid,p_id:invite}],['team_remove_admin',{p_bid:bid,p_admin:admin}]]);
});
function fakeRoot(){
 let listener;
 const root={isConnected:true,innerHTML:'',contains:()=>true,addEventListener:(key,fn)=>{listener=fn;}};
 root.click=(dataset={},attrs=[])=>listener({target:{closest:()=>({dataset,disabled:false,hasAttribute:x=>attrs.includes(x)})}});
 return root;
}
const flush=()=>new Promise(r=>setImmediate(r));
test('owner controller confirms changes, reloads and never grants financial permission',async()=>{
 const root=fakeRoot();let rpcCount=0;
 const data={team:{businesses:async()=>[member],administrators:async()=>rows,listInvites:async()=>invites,onboardingDraft:async()=>null,
  permissions:async()=>raw(),setPermission:async(...args)=>{rpcCount++;assert.deepEqual(args,[bid,admin,'agenda.manage',true,null]);}}};
 mountOwnerTeam(root,data,bid,opts);await flush();
 await root.click({otSelect:admin});await flush();
 await root.click({otPermission:'finance.income'});assert.equal(rpcCount,0);
 await root.click({otPermission:'agenda.manage'});assert.equal(rpcCount,0);assert(root.innerHTML.includes('Confirmar cambio'));
 await root.click({},['data-ot-confirm']);assert.equal(rpcCount,1);assert(root.innerHTML.includes('Cambio registrado.'));
});
test('owner controller fails closed on loss of membership without reading roster',async()=>{
 const root=fakeRoot();
 mountOwnerTeam(root,{team:{businesses:async()=>[{...member,role:'admin'}],administrators:async()=>assert.fail('Unauthorized read')}},bid,opts);
 await flush();
 assert(root.innerHTML.includes('cambió tu acceso'));assert(!root.innerHTML.includes('data-ot-create'));
});
test('pending invite lists assigned permissions and active admin shows permission descriptions',()=>{
 const pending=renderOwnerTeam({
  roster:[],
  invites:[{id:invite,name:'Memo',email:'memo@example.invalid',status:'pending',permissions:['agenda.view','clients.manage']}],
  allowNew:true
 });
 assert.match(pending,/Permisos asignados/);
 assert.match(pending,/Consultar agenda/);
 assert.match(pending,/Puede ver las citas del día y de la semana/);
 assert.match(pending,/Gestionar clientes/);
 assert.match(pending,/Puede ver y actualizar la lista de clientes/);
 assert.match(pending,/Copiar liga/);
 const legacy=renderOwnerTeam({
  roster:[],
  invites:[{id:invite,name:'Memo',email:'memo@example.invalid',status:'pending'}],
  allowNew:true
 });
 assert.match(legacy,/permisos base/);
 assert.match(legacy,/Gestionar citas/);
 assert.match(legacy,/Puede anotar, mover o cancelar citas/);
 const roster=rosterProjection(rows,invites),permissions=permissionProjection(raw());
 const active=renderOwnerTeam({roster,invites,selected:admin,permissions,...opts});
 assert.match(active,/Consultar agenda/);
 assert.match(active,/Puede ver las citas del día y de la semana/);
 assert.match(active,/Gestionar citas/);
 assert.match(active,/Puede anotar, mover o cancelar citas/);
});
test('owner explicitly confirms draft, does not create a second account or invite from master',async()=>{
 const root=fakeRoot();let calls=0,draft={name:'Encargada',email:'qa@example.invalid'};
 const data={team:{businesses:async()=>[member],administrators:async()=>[],listInvites:async()=>[],
 onboardingDraft:async()=>draft,resolveOnboardingDraft:async(...args)=>{assert.deepEqual(args,[bid,true]);calls++;draft=null;}}};
 mountOwnerTeam(root,data,bid,opts);await flush();
 assert(root.innerHTML.includes('Propuesta del alta'));
 await root.click({},['data-ot-draft-confirm']);assert.equal(calls,0);assert(root.innerHTML.includes('Confirmar cambio'));
 await root.click({},['data-ot-confirm']);assert.equal(calls,1);assert(!root.innerHTML.includes('Propuesta del alta'));
});
