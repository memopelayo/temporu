import test from 'node:test';
import assert from 'node:assert/strict';
import { temporuRuntime, bookingUrl, signupResendArgs, signupConfirmRedirect, recoveryRedirectTo, deliveryFlag, deliveryAllowed } from '../supabase/functions/_shared/temporu-runtime.mjs';
import {renderCitaEmail} from '../supabase/functions/_shared/cita-correo.mjs';
const qa=temporuRuntime('https://rtvtfhdwfemyjfqjpnrm.supabase.co');
const prod=temporuRuntime('https://akykvhposjgtfuferewp.supabase.co');
test('QA ignores accidental email and clean-link enablement; no request-controlled origin',()=>{
 assert.equal(deliveryFlag(qa,'true'),false);
 assert.equal(deliveryAllowed(qa,'true','cliente@ejemplo.com',''),false);
 assert.equal(bookingUrl(qa,'salon especial',true),qa.origin+'/reservar.html?n=salon%20especial');
 assert.equal(signupResendArgs(qa,'fixture@example.invalid').options.emailRedirectTo,qa.origin+'/alta/confirmacion.html');
 assert.equal(signupConfirmRedirect(qa),qa.origin+'/alta/confirmacion.html');
 assert.equal(recoveryRedirectTo(qa),qa.origin+'/alta/recuperar.html');
});
test('production confirmation and recovery redirects stay on Temporu alta pages',()=>{
 assert.equal(deliveryFlag(prod,'true'),true);
 assert.equal(deliveryFlag(prod,'false'),false);
 assert.equal(bookingUrl(prod,'salon',false),prod.origin+'/reservar.html?n=salon');
 assert.equal(bookingUrl(prod,'salon',true),prod.origin+'/negocios/salon');
 assert.equal(signupConfirmRedirect(prod),'https://temporu.com/alta/confirmacion.html');
 assert.equal(recoveryRedirectTo(prod),'https://temporu.com/alta/recuperar.html');
 assert.deepEqual(signupResendArgs(prod,'fixture@example.invalid'),{
  type:'signup',
  email:'fixture@example.invalid',
  options:{emailRedirectTo:'https://temporu.com/alta/confirmacion.html'},
 });
 assert.notEqual(signupResendArgs(prod,'fixture@example.invalid').options.emailRedirectTo, prod.origin+'/app/');
});
test('unknown or lookalike projects cannot send or start account confirmation',()=>{
 for(const value of [undefined,'','https://rtvtfhdwfemyjfqjpnrm.supabase.co.evil.invalid','http://akykvhposjgtfuferewp.supabase.co']) {
  const runtime=temporuRuntime(value);
  assert.equal(runtime,null);
  assert.equal(deliveryFlag(runtime,'true'),false);
  assert.throws(()=>signupResendArgs(runtime,'fixture@example.invalid'));
 }
});
test('appointment email uses the given verified QA origin',()=>{
 const mail=renderCitaEmail({businessName:'Salón ficticio',code:'ABCDEFGHJKLM',date:'2026-12-30'}, {publicOrigin:qa.origin,assetBase:qa.origin+'/app/assets/brand'});
 assert.equal(mail.manageUrl,qa.origin+'/cita.html?codigo=ABCDEFGHJKLM');
 assert.ok(!mail.html.includes('https://temporu.com'));
});
