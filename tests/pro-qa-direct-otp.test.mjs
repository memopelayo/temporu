import test from 'node:test';
import assert from 'node:assert/strict';
import {usesDirectQaOtp,sendDirectQaOtp} from '../supabase/functions/_shared/qa-direct-otp.mjs';
import {verifySignupOtp} from '../supabase/functions/_shared/alta-otp.mjs';
const runtime={kind:'qa',origin:'https://temporu-pro-test.memopelayo.workers.dev'};
const email='qa-test@example.invalid', userId='fake-uid', masterId='fake-master';
const env={apiKey:'synthetic-key',senderEmail:'test@example.invalid'};
function fixture({rate=false,mismatch=false,confirmed=false,overridden=false,failDelivery=false}={}){
 const calls=[];const user={id:userId,email,email_confirmed_at:confirmed?'2026-01-01':null,app_metadata:{temporu_password_pending:true}};
 const query={update(v){calls.push(['update',v]);return this;},eq(){return this},is(){return this},or(){return this},select(){return this},maybeSingle:async()=>({data:rate?null:{user_id:userId}})};
 const admin={auth:{admin:{getUserById:async()=>({data:{user}}),generateLink:async(v)=>{calls.push(['generate',v.type]);return {data:{user:{...user,id:mismatch?'other':user.id,email_confirmed_at:overridden?'2026-01-01':null},properties:{email_otp:'123456'}}}}}},from(table){assert.equal(table,'alta_clientes');return query}};
 const fetchImpl=async(url,opts)=>{const data=JSON.parse(opts.body);calls.push(['send',url,data]);return {ok:!failDelivery}};
 return {calls,args:{admin,runtime,email,userId,masterId,env,fetchImpl,now:()=>Date.parse('2026-12-27T00:00:00Z')}};
}
test('direct OTP only for exact configured Pro QA; never in production',async()=>{
 const f=fixture();assert.equal(usesDirectQaOtp(runtime),true);
 for(const origin of ['https://temporu.com','https://temporu-pro-test.memopelayo.workers.dev.evil.invalid','https://temporu-booking-router-test.memopelayo.workers.dev']){
  assert.equal((await sendDirectQaOtp({...f.args,runtime:{kind:'qa',origin}})).ok,false);
 } assert.equal((await sendDirectQaOtp({...f.args,runtime:{kind:'production',origin:runtime.origin}})).ok,false);assert.equal(f.calls.length,0);
});
test('direct OTP restricted to pending account with atomic cooldown',async()=>{
 for(const settings of [{rate:true},{mismatch:true},{confirmed:true},{overridden:true}]){
  const f=fixture(settings);assert.equal((await sendDirectQaOtp(f.args)).ok,false);assert.ok(!f.calls.some(x=>x[0]==='send'));
 }
});
test('native admin-generated six digits go only to Brevo, never returned',async()=>{
 const f=fixture();const r=await sendDirectQaOtp(f.args);assert.deepEqual(r,{ok:true});
 assert.equal(f.calls[0][1].otp_send_after,'2026-12-27T00:02:00.000Z');
 assert.deepEqual(f.calls[1],['generate','magiclink']);
 const send=f.calls[2];assert.equal(send[1],'https://api.brevo.com/v3/smtp/email');assert.deepEqual(send[2].to,[{email}]);
 assert.match(send[2].subject,/Temporu-Test QA/);assert.match(send[2].textContent,/123456/);assert.ok(!send[2].htmlContent.includes('href='));
 const bad=fixture({failDelivery:true});assert.deepEqual(await sendDirectQaOtp(bad.args),{ok:false,reason:'delivery'});
});
test('production uses signup; direct QA uses email; isolated session removed',async()=>{
 const types=[];let exits=0;const auth={verifyOtp:async(v)=>{types.push(v.type);return {data:{user:{id:userId}}}},signOut:async()=>{exits++}};
 assert.equal((await verifySignupOtp(auth,email,'123456')).ok,true);
 assert.equal((await verifySignupOtp(auth,email,'123456','email')).ok,true);
 assert.deepEqual(types,['signup','email']);assert.equal(exits,2);
});
