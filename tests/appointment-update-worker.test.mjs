import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const path=new URL('../supabase/functions/appointment-updates/index.ts',import.meta.url);
const original=await readFile(path,'utf8');
const mockSource=original.replace("import { createClient } from 'npm:@supabase/supabase-js@2.49.1';","const createClient=(...args)=>globalThis.__workerClient(...args);").replace(/from '(\.\.\/[^']+)'/g,(_,p)=>"from '"+new URL(p,path).href+"'");
const id='00000000-0000-4000-8000-000000000001',code='ABCDEF234567',secret='fixture-only-'.repeat(4);
const payload={business_name:'Atlas',staff_name:'Luis',service_name:'Corte',date:'2026-12-28',start_min:600,price:250,reference:'ABC234',client_name:'Cliente',code};
async function fixture({enabled=true,provider=200,allow=true,project='production',rows=[]}={}){
 const logs=[],deliveries=[],env={SUPABASE_URL:project==='production'?'https://akykvhposjgtfuferewp.supabase.co':'https://rtvtfhdwfemyjfqjpnrm.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'mock-service',SUPABASE_ANON_KEY:'mock-anon',BREVO_API_KEY:'mock-provider',BREVO_SENDER_EMAIL:'sender@example.invalid',CITA_EMAIL_ENABLED:'true',APPOINTMENT_UPDATES_ENABLED:enabled?'true':'false',APPOINTMENT_DISPATCH_SECRET:secret};
 const previous={Deno:globalThis.Deno,fetch:globalThis.fetch,client:globalThis.__workerClient};let serve;
 globalThis.Deno={env:{get:k=>env[k]},serve:fn=>{serve=fn;}};
 globalThis.__workerClient=(_url,key)=>({auth:{getUser:async()=>({data:{user:{id}},error:null})},rpc:async(name,args)=>{
  logs.push({name,args});if(name==='appointment_mail_access')return{data:allow,error:null};
  if(name==='appointment_mail_claim'||name==='appointment_mail_claim_dispatch')return{data:rows.shift()||null,error:null};
  if(name==='appointment_mail_finish')return{data:null,error:null};throw Error('unexpected RPC');
 }});
 globalThis.fetch=async(_url,args)=>{deliveries.push(JSON.parse(args.body));return{ok:provider===200,status:provider}};
 await import('data:text/javascript,'+encodeURIComponent(mockSource+'\n// test '+Math.random()));
 return {logs,deliveries,request:async(body,headers={})=>{const r=await serve(new Request('https://fixture.invalid',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)}));return {status:r.status,...await r.json()};},restore:()=>{globalThis.Deno=previous.Deno;globalThis.fetch=previous.fetch;globalThis.__workerClient=previous.client;}};
}
const row=(kind='change')=>({id,recipient:'customer@example.invalid',kind,payload});
test('disabled release gate never claims or delivers',async()=>{const f=await fixture({enabled:false,rows:[row()]});try{assert.equal((await f.request({code})).reason,'not_configured');assert.equal(f.logs.length,0);assert.equal(f.deliveries.length,0);}finally{f.restore();}});
test('scheduler cannot claim without secret; authorized scheduler sends once',async()=>{const f=await fixture({rows:[row()]});try{assert.equal((await f.request({dispatch:id})).status,403);assert.equal(f.logs.length,0);assert.equal((await f.request({dispatch:id},{'x-temporu-dispatch':secret})).delivered,1);assert.equal(f.deliveries.length,1);}finally{f.restore();}});
test('admin mail access requires same-business permission',async()=>{const f=await fixture({allow:false,rows:[row()]});try{assert.equal((await f.request({business:id,appointment:id},{Authorization:'Bearer dummy'})).status,403);assert.deepEqual(f.logs.map(x=>x.name),['appointment_mail_access']);assert.equal(f.deliveries.length,0);}finally{f.restore();}});
test('each queued modification has a distinct email; client-supplied address ignored',async()=>{const f=await fixture({rows:[row(),row('cancelled')]});try{assert.equal((await f.request({code,email:'other@example.invalid'})).delivered,2);assert.equal(f.deliveries.length,2);assert(f.deliveries.every(x=>x.to[0].email==='customer@example.invalid'));assert.match(f.deliveries[1].subject,/cancelada/);}finally{f.restore();}});
test('ambiguous provider response is not automatically retried',async()=>{const f=await fixture({provider:503,rows:[row()]});try{assert.equal((await f.request({code})).reason,'provider_error');assert.equal(f.logs.at(-1).args.p_state,'unknown');assert.equal(f.deliveries.length,1);}finally{f.restore();}});
test('QA does not deliver to a recipient outside allowlist',async()=>{const f=await fixture({project:'qa',rows:[row()]});try{assert.equal((await f.request({code})).reason,'qa_delivery_disabled');assert.equal(f.deliveries.length,0);}finally{f.restore();}});
