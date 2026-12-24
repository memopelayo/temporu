import test from 'node:test';
import assert from 'node:assert/strict';
import {createMaintenanceHandler} from '../supabase/functions/_shared/media-maintenance.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const token='schedule-test-only-not-a-real-secret';
const workerSecret='worker-test-only-not-a-real-secret';
const row={business_id:id(1),kind:'logo',version:id(2),gc_token:id(3)};
function fake({enabled=true,allowArchived=false,claims=[row],code=204,receipt=true}={}){
 const calls=[],fetches=[];
 const db={rpc:async(name,args)=>{calls.push([name,args]);return {data:name==='business_media_gc_claim'?claims:receipt};}};
 const handler=createMaintenanceHandler({db,workerUrl:'https://qa.example',workerSecret,scheduleSecret:token,uploadSecret:'upload-secret',enabled,allowArchived,fetcher:async(url,opts)=>{fetches.push([url,opts]);return new Response(null,{status:code});}});
 return {handler,calls,fetches};
}
const req=auth=>new Request('https://example.test/maintenance',{method:'POST',headers:{authorization:'Bearer '+auth}});
test('maintenance disabled or unauthorized never claims or deletes',async()=>{
 const f=fake({enabled:false});assert.equal((await f.handler(req(token))).status,503);assert.equal(f.calls.length,0);
 const b=fake();assert.equal((await b.handler(req(workerSecret))).status,401);assert.equal(b.calls.length,0);
});
test('maintenance uses DB claims only, defaults to unconfirmed objects, acknowledges verified delete',async()=>{
 const f=fake();const r=await f.handler(req(token));assert.deepEqual(await r.json(),{claimed:1,done:1,pending:0});
 assert.deepEqual(f.calls,[['business_media_gc_claim',{p_limit:8,p_allow_archived:false}],['business_media_gc_done',{p_version:row.version,p_token:row.gc_token}]]);
 assert.equal(f.fetches[0][0],'https://qa.example/internal/media/'+row.business_id+'/logo/'+row.version+'.webp');
 assert.equal(f.fetches[0][1].headers.authorization,'Bearer '+workerSecret);
 const bad=fake({claims:[{...row,kind:'person'}]});assert.equal((await bad.handler(req(token))).status,502);assert.equal(bad.fetches.length,0);
});
test('failed object deletion or lost DB acknowledgement leaves pending for lease retry',async()=>{
 const f=fake({code:502});assert.equal((await f.handler(req(token))).status,207);assert.equal(f.calls.length,1);
 const b=fake({receipt:false});assert.deepEqual(await (await b.handler(req(token))).json(),{claimed:1,done:0,pending:1});
});
