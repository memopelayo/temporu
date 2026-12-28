import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {requestRuntime,combinedQaAllowlist,deliveryAllowed,bookingUrl} from '../supabase/functions/_shared/temporu-runtime.mjs';
import {renderCitaEmail} from '../supabase/functions/_shared/cita-correo.mjs';
import {renderResumenEmail} from '../supabase/functions/_shared/resumen-correo.mjs';
import {renderInviteMail} from '../supabase/functions/_shared/invite-correo.mjs';
const qa='https://rtvtfhdwfemyjfqjpnrm.supabase.co', prod='https://akykvhposjgtfuferewp.supabase.co';
const pro='https://temporu-pro-test.memopelayo.workers.dev', asset='https://temporu.com/app/assets/brand';
test('Pro QA mantiene origen, restricciones y correo rediseñado',()=>{
 const runtime=requestRuntime(qa,pro,pro);
 assert.equal(runtime.origin,pro);
 assert.equal(requestRuntime(qa,pro,undefined),null);
 assert.equal(requestRuntime(prod,pro,pro).origin,'https://temporu.com');
 assert.equal(requestRuntime(qa,'https://invalid.example',pro).origin,'https://temporu-booking-router-test.memopelayo.workers.dev');
 assert.equal(bookingUrl(runtime,'test',true),pro+'/negocios/test');
 assert.equal(deliveryAllowed(runtime,'true','other@example.com',combinedQaAllowlist('allowed@example.com','extra@example.com')),false);
 assert.equal(deliveryAllowed(runtime,'true','extra@example.com',combinedQaAllowlist('allowed@example.com','extra@example.com')),true);
 for (const name of ['alta-resumen','cita-confirmacion','admin-invite']){
  const source=readFileSync(new URL('../supabase/functions/'+name+'/index.ts',import.meta.url),'utf8');
  assert.match(source,/requestRuntime\(/);
  assert.match(source,/combinedQaAllowlist\(Deno.env.get\('QA_EMAIL_ALLOWLIST'\), Deno.env.get\('QA_EMAIL_ALLOWLIST_EXTRA'\)\)/);
  assert.ok(source.includes(asset));
 }
 const mail=renderInviteMail({businessName:'Demo',adminName:'Admin',link:pro+'/app/?team=select',assetBase:asset});
 assert.ok(mail.html.includes(pro+'/app/?team=select'));
 assert.ok(mail.html.includes(asset+'/mail-divider.png'));
 assert.ok(mail.text.includes(pro+'/app/?team=select'));
 assert.ok(!renderInviteMail({link:pro+'.evil.example/app/'}).text.includes('evil.example'));
 const summary=renderResumenEmail({name:'Demo',ownerUrl:pro+'/app/?n=demo',bookUrl:pro+'/negocios/demo'});
 assert.ok(summary.text.includes(pro+'/app/?n=demo'));
 assert.ok(summary.text.includes(pro+'/negocios/demo'));
 assert.ok(!renderResumenEmail({name:'Demo',ownerUrl:'https://evil.example/app/'}).text.includes('evil.example'));
 const cita=renderCitaEmail({businessName:'Demo',code:'AB23CD45EF67'}, {publicOrigin:pro});
 assert.equal(cita.manageUrl,pro+'/cita.html?codigo=AB23CD45EF67');
});
