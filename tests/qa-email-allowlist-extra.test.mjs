import test from 'node:test';
import assert from 'node:assert/strict';
import {combinedQaAllowlist, authMailRecipientAllowed, deliveryAllowed, temporuRuntime} from '../supabase/functions/_shared/temporu-runtime.mjs';
const qa=temporuRuntime('https://rtvtfhdwfemyjfqjpnrm.supabase.co');
const prod=temporuRuntime('https://akykvhposjgtfuferewp.supabase.co');
test('additional QA email never replaces existing recipient',()=>{
 const list=combinedQaAllowlist('first@example.invalid, FIRST@example.invalid','second@example.invalid,invalid');
 assert.equal(list,'first@example.invalid,second@example.invalid');
 for(const email of ['first@example.invalid','second@example.invalid']) {
   assert.equal(authMailRecipientAllowed(qa,email,list),true);
   assert.equal(deliveryAllowed(qa,'true',email,list),true);
   assert.equal(deliveryAllowed(qa,'false',email,list),false);
 }
 assert.equal(authMailRecipientAllowed(qa,'third@example.invalid',list),false);
 assert.equal(authMailRecipientAllowed(null,'first@example.invalid',list),false);
});
test('no extra config retains prior behavior; empty list fails closed; production unchanged',()=>{
 assert.equal(combinedQaAllowlist('first@example.invalid',undefined),'first@example.invalid');
 assert.equal(authMailRecipientAllowed(qa,'first@example.invalid',combinedQaAllowlist(undefined,undefined)),false);
 assert.equal(authMailRecipientAllowed(prod,'any@example.invalid',''),true);
 assert.equal(deliveryAllowed(prod,'false','any@example.invalid',''),false);
});