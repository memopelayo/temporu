import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatchPendingAbsenceMail} from '../app/js/absence-management.js';
import {applyBusinessMedia} from '../app/js/team/business-media.js';

test('absence registration wakes unique pending email events and continues after one failure',async()=>{
 const row=(id,mail='pending',has_email=true)=>({has_email,mail,current:{id}});
 const calls=[];
 await dispatchPendingAbsenceMail([row('a'),row('a'),row('sent','sent'),row('no-mail','pending',false),row('uncertain','unknown'),row('b'),row('c'),row('d')],'business',async x=>{calls.push(x);if(x.appointment==='b')throw Error('network');});
 assert.deepEqual(calls.map(x=>x.appointment),['a','b','c','d']);
 assert.ok(calls.every(x=>x.business==='business'));
});
test('hanging logo request cannot keep the agenda blank; abort and keep business data',async()=>{
 const state={business:{id:'a',logoDataUrl:'legacy'},appointments:[{id:'kept'}]};
 let signal;
 const result=await applyBusinessMedia(state,{publicState:(_id,s)=>{signal=s;return new Promise(()=>{});}},10);
 assert.equal(result,state);assert.equal(signal.aborted,true);
 assert.equal(state.business.logoDataUrl,null);assert.equal(state.appointments[0].id,'kept');
});
