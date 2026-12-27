import test from 'node:test';
import assert from 'node:assert/strict';
import { temporuRuntime, bookingUrl, signupResendArgs, signupConfirmRedirect, recoveryRedirectTo, deliveryFlag, deliveryAllowed, requestRuntime, inviteRuntime } from '../supabase/functions/_shared/temporu-runtime.mjs';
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

test('Pro QA origin is exact and configured; Team and production stay unchanged',()=>{
 const q='https://rtvtfhdwfemyjfqjpnrm.supabase.co',p='https://akykvhposjgtfuferewp.supabase.co',pro='https://temporu-pro-test.memopelayo.workers.dev';
 assert.equal(requestRuntime(q,pro,undefined),null);
 assert.equal(requestRuntime(q,pro,pro+'.evil.invalid'),null);
 const selected=requestRuntime(q,pro,pro);
 assert.equal(selected.origin,pro); assert.equal(deliveryAllowed(selected,'true','qa@example.invalid',''),false);
 assert.equal(signupResendArgs(selected,'qa@example.invalid').options.emailRedirectTo,pro+'/alta/confirmacion.html');
 assert.equal(bookingUrl(selected,'salon',true),pro+'/negocios/salon');
 assert.equal(requestRuntime(q,qa.origin,pro),qa);
 assert.equal(requestRuntime(q,pro+'.evil.invalid',pro),qa);
 assert.equal(requestRuntime(p,pro,pro),prod);
 assert.equal(inviteRuntime(q,undefined),null); assert.equal(inviteRuntime(q,pro).origin,pro); assert.equal(inviteRuntime(p,pro),prod);
 assert.equal(inviteRuntime('https://evil.invalid',pro),null);
});

