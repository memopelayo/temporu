import test from 'node:test';
import assert from 'node:assert/strict';
import {createMediaHandler} from '../supabase/functions/_shared/business-media.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),bid=id(1),actor=id(2),v=id(3);
const base='https://qa.example/functions/v1/business-media?bid='+bid;
function fixture({deny=false,revoke=false,publicOnly=false,changed=false,enabled=true}={}){
 const calls=[],fetches=[];let reads=0;
 const db={rpc:async(name,args)=>{calls.push([name,args]);switch(name){
 case 'business_media_state':return {data:{writable:true,slots:{}}};
 case 'business_media_begin':return deny?{error:{code:'42501'}}:{data:v};
 case 'business_media_finish':return revoke?{error:{code:'42501'}}:{data:{revision:v,version:v}};
 case 'business_media_remove':return {data:{revision:v,version:null}};
 case 'business_media_public':return {data:{logo:{version:(!changed||++reads===1)?v:null}}};
 }}};
 const handler=createMediaHandler({db,authenticate:async r=>r.headers.get('authorization')==='Bearer test'?actor:null,workerUrl:'https://private.example',secret:'test-secret-not-real-'.repeat(2),enabled,publicOnly,fetcher:async(url,opts)=>{fetches.push([url,opts]);return opts.method==='PUT'?Response.json({key:bid+'/logo/'+v+'.webp',sha256:'a'.repeat(64),width:30,height:40,bytes:42},{status:201}):new Response(new Uint8Array([1,2]),{headers:{'content-type':'image/webp'}});}});
 return {handler,calls,fetches};
}
function upload(auth='Bearer test'){return new Request(base+'&kind=logo',{method:'PUT',headers:{authorization:auth,'content-type':'image/jpeg'},body:new Uint8Array([1,2])});}
test('gateway authenticates and checks permission before worker, never calls worker on deny',async()=>{
 const f=fixture();assert.equal((await f.handler(upload('no'))).status,401);assert.equal(f.calls.length,0);
 const d=fixture({deny:true});assert.equal((await d.handler(upload())).status,403);assert.equal(d.fetches.length,0);
 const off=fixture({enabled:false});assert.equal((await off.handler(upload())).status,503);assert.equal(off.calls.length,0);
});
test('gateway sends normalized media to immutable key, commits only with trusted worker result; rechecks revocation',async()=>{
 const f=fixture();assert.equal((await f.handler(upload())).status,200);
 assert.deepEqual(f.calls.map(c=>c[0]),['business_media_begin','business_media_finish']);
 assert.equal(f.calls[0][1].p_actor,actor);assert.equal(f.calls[1][1].p_version,v);
 assert.equal(f.fetches[0][0],'https://private.example/internal/media/'+bid+'/logo/'+v+'.webp');
 assert.equal(f.fetches[0][1].redirect,'error');
 const revoked=fixture({revoke:true});assert.equal((await revoked.handler(upload())).status,403);
});
test('public only reads active version and rechecks before serving',async()=>{
 const f=fixture({publicOnly:true});assert.equal((await f.handler(new Request(base+'&kind=logo&version='+id(99)))).status,404);assert.equal(f.fetches.length,0);
 assert.equal((await f.handler(new Request(base+'&kind=logo&version='+v))).status,200);
 const c=fixture({publicOnly:true,changed:true});assert.equal((await c.handler(new Request(base+'&kind=logo&version='+v))).status,404);
});

import {createMediaAccess,applyBusinessMedia,projectMedia} from '../app/js/team/business-media.js';
test('client shows only current R2 refs and does not revive removed or unavailable legacy logo',async()=>{
 const state=()=>({business:{id:bid,logoPath:'legacy.png',logoDataUrl:'https://legacy.example/logo.png'}});
 const media={publicState:async()=>({logo:{version:null},local:{version:v}}),publicUrl:(_bid,kind)=>'https://media.example/'+kind};
 const s=await applyBusinessMedia(state(),media);assert.equal(s.business.logoDataUrl,null);assert.equal(s.business.localPhotoUrl,'https://media.example/local');assert.equal(s.business.logoPath,'legacy.png');
 assert.equal((await applyBusinessMedia(state(),{publicState:async()=>{throw Error('unavailable');}})).business.logoDataUrl,null);
 assert.equal((await applyBusinessMedia(state(),{publicState:async()=>({})})).business.logoDataUrl,'https://legacy.example/logo.png');
 assert.throws(()=>projectMedia({logo:{version:'untrusted-url'}}));
});
test('client sends expected revision and bearer only to configured gateway',async()=>{
 const seen=[];
 const access=createMediaAccess({base:'https://qa.example',anonKey:'public-key',ensure:async()=>({auth:{getSession:async()=>({data:{session:{access_token:'session'}}})}}),fetcher:async(url,opts)=>{seen.push([url,opts]);return Response.json({revision:v,version:v});}});
 await access.put(bid,'logo',v,new Blob(['optimized'],{type:'image/webp'}));
 const [url,opts]=seen[0];assert.equal(new URL(url).searchParams.get('expected'),v);assert.equal(opts.headers.authorization,'Bearer session');assert.equal(opts.headers['content-type'],'image/webp');
});
