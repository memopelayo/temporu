import test from 'node:test';
import assert from 'node:assert/strict';
import {renderQaOtp,usesDirectQaOtp,QA_PRO_ORIGIN} from '../supabase/functions/_shared/qa-direct-otp.mjs';
test('QA OTP is branded and only enabled for the exact QA origin',()=>{
 const mail=renderQaOtp('012345');
 assert.match(mail.html,/012345/);
 assert.match(mail.html,/logo-temporu-email.png/);
 assert.match(mail.html,/Temporu-Test QA/);
 assert.match(mail.text,/012345/);
 assert.throws(()=>renderQaOtp('<img>'));
 assert.equal(usesDirectQaOtp({kind:'qa',origin:QA_PRO_ORIGIN}),true);
 assert.equal(usesDirectQaOtp({kind:'production',origin:QA_PRO_ORIGIN}),false);
 assert.equal(usesDirectQaOtp({kind:'qa',origin:'https://temporu.com'}),false);
});
