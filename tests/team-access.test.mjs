import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseMembership,effectivePermissions,agendaProjection,mayCancel} from '../app/js/team/access.js';
import {createTeamAccess} from '../app/js/team/connection.js';
import {renderAdminAgenda} from '../app/js/team/panel.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner={id:id(1),slug:'owner-a',name:'Dueño A',role:'owner',suspended:false};
const admin={id:id(2),slug:'admin-b',name:'Admin B',role:'admin',suspended:false};
const date='2099-12-24';
function payload(giro='barberia',read_only=false){
  return {business:{id:admin.id,name:'Negocio <script>',giro_id:giro,read_only},appointments:[
    {id:id(4),client_name:'<img src=x onerror=alert(1)>',staff_id:id(3),staff_name:'Persona',service_name:'Servicio',
      date,start_min:600,end_min:630,status:'confirmada',updated_at:'2026-12-24T12:00:00Z',price_mxn:987654,code:'NO-PUBLICAR',
      whatsapp:'5551234567',notes:'SECRET-NOTE',client_email:'PRIVATE-EMAIL',example:false},
  ],staff:[{id:id(3),active:true,name:'Persona',color:'red; background:url(x)'}],blocks:[],confirmed_booking_value_mxn:987654};
}
const both=effectivePermissions({suspended:false,permissions:[{key:'agenda.view',effective:true},{key:'agenda.manage',effective:true}]});
const view=new Set(['agenda.view']);
test('single owner retains owner route; admin distinct',()=>{
 assert.equal(chooseMembership([owner],null).kind,'owner');
 assert.equal(chooseMembership([admin],null).kind,'admin');
});
test('multiple memberships never silently choose owner; explicit membership scoped',()=>{
 assert.equal(chooseMembership([owner,admin],null).kind,'select');
 assert.equal(chooseMembership([owner,admin],admin.slug).kind,'admin');
 assert.equal(chooseMembership([owner,admin],owner.id).kind,'owner');
});
test('foreign URL or suspended account never falls back to owner',()=>{
 assert.equal(chooseMembership([owner,admin],'not-mine').kind,'select');
 const r=chooseMembership([owner,{...admin,suspended:true}],admin.slug);
 assert.equal(r.kind,'select');assert.equal(r.unavailable,true);
});
test('staff legacy, malformed, or duplicate membership rejected',()=>{
 assert.throws(()=>chooseMembership([{...admin,role:'staff'}],null));
 assert.throws(()=>chooseMembership([owner,owner],null));
 assert.equal(chooseMembership([],null).kind,'select');
});
test('pending invitations use selector with one owner',()=>{
 assert.equal(chooseMembership([owner],null,true).kind,'select');
});
test('effective permissions only, suspended yields empty',()=>{
 assert.deepEqual([...effectivePermissions({suspended:false,permissions:[{key:'agenda.view',effective:true},{key:'agenda.manage',effective:false}]})],['agenda.view']);
 assert.equal(effectivePermissions({suspended:true,permissions:[{key:'agenda.view',effective:true}]}).size,0);
});
test('strict projection excludes financial and confidential fields even if returned',()=>{
 const a=agendaProjection(payload(),admin.id,date);const s=JSON.stringify(a);
 for(const secret of ['987654','NO-PUBLICAR','5551234567','SECRET-NOTE','PRIVATE-EMAIL'])assert(!s.includes(secret));
 assert.throws(()=>agendaProjection(payload(),owner.id,date));
});
test('cancel only confirmed with permission pair, version and active plan',()=>{
 const a=agendaProjection(payload(),admin.id,date),p=a.appointments[0];
 assert(mayCancel(both,a,p));assert(!mayCancel(view,a,p));
 assert(!mayCancel(both,agendaProjection(payload('barberia',true),admin.id,date),p));
 assert(!mayCancel(both,a,{...p,status:'cancelada'}));assert(!mayCancel(both,a,{...p,updated_at:null}));
});
for(const [giro,vocab] of [['barberia','Barberos'],['salon','Estilistas'],['unas','Manicuristas']]){
 test('admin renderer: '+giro+' vocab, correct time, escape input, no financial detail',()=>{
    const a=agendaProjection(payload(giro),admin.id,date);
    const html=renderAdminAgenda({member:admin,agenda:a,date,filter:'all',perms:view,confirmId:null});
    assert(html.includes(vocab));assert(html.includes('10:00 a.m.'));assert(html.includes('10:30 a.m.'));
    assert(!html.includes('<img src=x'));assert(!html.includes('987654'));assert(!html.includes('data-team-confirm'));
    const edit=renderAdminAgenda({member:admin,agenda:a,date,filter:'all',perms:both,confirmId:id(4)});
    assert(edit.includes('Confirmar cancelación'));
    const past=agendaProjection({...payload(giro),appointments:payload(giro).appointments.map(a=>({...a,date:'2000-01-01'}))},admin.id,'2000-01-01');
    const historical=renderAdminAgenda({member:admin,agenda:past,date:'2000-01-01',filter:'all',perms:both,confirmId:id(4)});
    assert(!historical.includes('Confirmar cancelación'));
 });
}
test('adapter uses same client factory and exact scoped RPC arguments',async()=>{
 const calls=[];const client={rpc:async(name,args)=>{calls.push({name,args});return {data:[],error:null};}};
 const access=createTeamAccess(async()=>client);
 await access.businesses();await access.permissions(admin.id,id(9));await access.agenda(admin.id,date);await access.cancel(admin.id,id(4),'version');
 assert.deepEqual(calls.map(c=>c.name),['team_my_businesses','team_read_permissions','team_admin_agenda','team_admin_cancel']);
 assert.deepEqual(calls[2].args,{p_bid:admin.id,p_from:date,p_to:date});
 assert.deepEqual(calls[3].args,{p_bid:admin.id,p_appointment:id(4),p_expected_updated_at:'version'});
});
