import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecovery, parseRecovery, recoveryRedirect, recoveryPageLocation} from '../app/js/password-recovery.js';
const origin='https://temporu-booking-router-test.memopelayo.workers.dev';
const config={url:'https://rtvtfhdwfemyjfqjpnrm.supabase.co',anonKey:'sb_publishable_fake_test'};
test('recovery is bound to matching project origin',()=>{
  assert.equal(recoveryRedirect(config,origin),origin+'/alta/recuperar.html');
  const pro='https://temporu-pro-test.memopelayo.workers.dev';
  assert.equal(recoveryRedirect(config,pro),pro+'/alta/recuperar.html');
  for (const bad of ['https://temporu.com',pro+'.evil.invalid',pro+'/',pro+':443','http://temporu-pro-test.memopelayo.workers.dev']) assert.throws(()=>recoveryRedirect(config,bad));
  assert.throws(()=>recoveryRedirect({...config,anonKey:'sb_secret_fake'},origin));
});
test('accept only explicit recovery and reject error, signup and malformed hash',()=>{
  assert.equal(parseRecovery('').kind,'request');
  assert.equal(parseRecovery('#type=signup&access_token=a&refresh_token=b').kind,'invalid');
  assert.equal(parseRecovery('#type=recovery&error_code=otp_expired').kind,'invalid');
  assert.equal(parseRecovery('#type=recovery&token_hash=abc').kind,'invalid');
  assert.equal(parseRecovery('#type=recovery&token_hash=abcdefghijklmnopqrstuvwxyz').kind,'otp');
  assert.equal(parseRecovery('#type=recovery&access_token=a&refresh_token=b').kind,'session');
  assert.equal(parseRecovery('?type=recovery&error_code=otp_expired').kind,'invalid');
  assert.equal(parseRecovery('?type=recovery&token_hash=abcdefghijklmnopqrstuvwxyz').kind,'otp');
});
test('use isolated session, provider recovery and local signout; no explicit user ID',async()=>{
  let options; const calls=[];
  const factory=(_u,_k,o)=>{
    options=o;
    return {
      auth:{
        resetPasswordForEmail:async(...args)=>{calls.push(args);return {error:null}},
        verifyOtp:async(args)=>{calls.push(args);return {data:{session:{}},error:null}},
        updateUser:async(args)=>{calls.push(args);return {error:null}},
        signOut:async(args)=>{calls.push(args);return {error:null}}
      },
      functions:{invoke:async(name,args)=>{calls.push([name,args]);return {data:{ok:true},error:null}}}
    };
  };
  const r=await createRecovery(config,origin,factory);
  assert.equal(options.auth.persistSession,false);
  assert.equal(options.auth.detectSessionInUrl,false);
  await r.request('test@example.invalid');
  await r.verify(parseRecovery('#type=recovery&token_hash=abcdefghijklmnopqrstuvwxyz'));
  await r.update('MockPassword8');
  await r.completeAlta();
  await r.finish();
  assert.deepEqual(calls,[['test@example.invalid',{redirectTo:origin+'/alta/recuperar.html'}],{token_hash:'abcdefghijklmnopqrstuvwxyz',type:'recovery'},{password:'MockPassword8'},['alta-cliente',{body:{action:'complete'}}],{scope:'local'}]);
});
test('failed recovery cannot be treated as verified',async()=>{
  const r=await createRecovery(config,origin,()=>({auth:{verifyOtp:async()=>({error:{message:'expired'}})}}));
  await assert.rejects(r.verify({kind:'otp',tokenHash:'test'}),/no es válido/);
});


test('recovery page visual division is independent of credentials',()=>{
  assert.deepEqual(recoveryPageLocation('','?brand=salud'),{brand:'salud',info:{kind:'request'}});
  assert.deepEqual(recoveryPageLocation('','?brand=master'),{brand:null,info:{kind:'request'}});
  assert.equal(recoveryPageLocation('','?brand=salud&type=recovery&token_hash=abcdefghijklmnopqrstuvwxyz').info.kind,'otp');
  assert.equal(recoveryPageLocation('#type=signup&access_token=a&refresh_token=b','?brand=salud').info.kind,'invalid');
  assert.equal(recoveryPageLocation('','?brand=salud&error_code=otp_expired').info.kind,'invalid');
});
test('appearance recognition is cosmetic and verified Master lookup cannot precede recovery verification',async()=>{
  const calls=[];
  const r=await createRecovery({...config,passkeysEnabled:true},origin,()=>({
    rpc:async(name,args)=>{calls.push([name,args]);return {data:true,error:null}},
    auth:{verifyOtp:async()=>({data:{session:{}},error:null})}
  }));
  assert.equal(await r.verifiedMaster(),false);
  assert.equal(await r.recognizeAppearance('invalid','user@example.invalid'),false);
  assert.equal(calls.length,0);
  assert.equal(await r.recognizeAppearance('a'.repeat(64),'user@example.invalid'),true);
  await assert.rejects(r.update('Password8'),/Primero verifica/);
  await r.verify({kind:'otp',tokenHash:'test'});
  assert.equal(await r.verifiedMaster(),true);
  assert.equal(calls[1][0],'is_platform_master');
});
