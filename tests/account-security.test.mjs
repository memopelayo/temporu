import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountSecurity} from '../app/js/data/account-security.js';
function mock(id='me',err=null){
 const calls=[];
 const api=createAccountSecurity(async()=>({
  auth:{
   getUser:async()=>({data:{user:{id}}}),
   updateUser:async args=>{calls.push(['update',args]);return {error:err};},
   reauthenticate:async()=>{calls.push(['nonce']);return {error:err};},
   signOut:async args=>{calls.push(['signOut',args]);return {error:err};}
  },
  rpc:async name=>{calls.push(['rpc',name]);return {data:{sessions:[],activity:[]},error:err};}
 }));
 return {api,calls};
}
test('password update requires a current password and passes provider nonce only when supplied',async()=>{
 const {api,calls}=mock();
 await assert.rejects(api.updateOwnPassword('me','','NuevaClave'),/distinta/);
 await assert.rejects(api.updateOwnPassword('me','same','same'),/distinta/);
 await api.updateOwnPassword('me','old','new');
 await api.requestPasswordNonce('me');
 await api.updateOwnPassword('me','old','new','123456');
 assert.deepEqual(calls,[['update',{current_password:'old',password:'new'}],['nonce'],['update',{current_password:'old',password:'new',nonce:'123456'}]]);
});
test('account changes deny a different or missing verified user and invalid scope',async()=>{
 const {api,calls}=mock('other');
 await assert.rejects(api.updateOwnPassword('me','old','new'),/sesión cambió/);
 await assert.rejects(api.requestPasswordNonce('me'),/sesión cambió/);
 await assert.rejects(api.closeAccountSessions('me','global'),/sesión cambió/);
 await assert.rejects(api.accountSecurityOverview('me'),/sesión cambió/);
 await assert.rejects(api.closeAccountSessions('other','bad'),/inválido/);
 assert.deepEqual(calls,[]);
});
test('uses native others/global scopes and reads an argument-free own-account overview',async()=>{
 const {api,calls}=mock();
 await api.closeAccountSessions('me','others');
 await api.closeAccountSessions('me','global');
 assert.deepEqual(await api.accountSecurityOverview('me'),{sessions:[],activity:[]});
 assert.deepEqual(calls,[['signOut',{scope:'others'}],['signOut',{scope:'global'}],['rpc','account_security_overview']]);
});
test('provider rejection is propagated and not reported as success',async()=>{
 const err={code:'current_password_mismatch'};const {api}=mock('me',err);
 await assert.rejects(api.updateOwnPassword('me','wrong','new'),e=>e===err);
 await assert.rejects(api.closeAccountSessions('me','others'),e=>e===err);
});
