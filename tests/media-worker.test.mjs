import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{cleanWebp} from '../cloudflare/media-worker/src/index.mjs';
import {prepareLocalPhoto,MAX_LOCAL_PHOTO_BYTES} from '../app/js/team/brand-media.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const secret='internal-test-secret-not-a-real-secret';
const jpeg=Uint8Array.of(255,216,255,224,0,0);
const path=kind=>'/internal/media/'+id(1)+'/'+kind+'/'+id(2)+'.webp';
const chunk=(tag,data)=>{const b=Buffer.alloc(8+data.length+(data.length%2));b.write(tag);b.writeUInt32LE(data.length,4);Buffer.from(data).copy(b,8);return b;};
// Structural RIFF fixtures only; the actual codec is the live Cloudflare binding.
const webp=(...chunks)=>{const b=Buffer.concat([Buffer.from('RIFF0000WEBP'),...chunks]);b.writeUInt32LE(b.length-8,4);return b;};
const tiny=webp(chunk('VP8L',Uint8Array.of(47,0,0,0,0)));
function fake(outputs=[tiny]){
 const objects=new Map(),calls=[],writes=[];
 const env={MEDIA_INTERNAL_SECRET:secret,IMAGES:{
  info:async stream=>{const b=new Uint8Array(await new Response(stream).arrayBuffer());return b[0]===255?{format:'image/jpeg',width:1600,height:1200}:{format:'image/webp',width:100,height:75};},
  input:()=>({transform:opts=>({output:async o=>{calls.push([opts,o]);const bytes=outputs[Math.min(calls.length-1,outputs.length-1)];return {response:()=>new Response(bytes)};}})})
 },MEDIA:{
  head:async key=>objects.get(key)??null,
  delete:async key=>{objects.delete(key);},
  get:async key=>objects.has(key)?{...objects.get(key),body:new Blob([tiny]).stream()}:null,
  put:async(key,bytes,opts)=>{writes.push({key,bytes,opts});assert.equal(opts.onlyIf.get('if-none-match'),'*');if(objects.has(key))return null;const obj={size:bytes.length,httpMetadata:opts.httpMetadata,customMetadata:opts.customMetadata};objects.set(key,obj);return obj;}
 }};
 return {env,calls,writes,objects};
}
function req(p=path('logo'),{auth=secret,method='PUT',type='image/jpeg',body=jpeg,headers={}}={}){
 const options={method,headers:{authorization:'Bearer '+auth,'content-type':type,'x-media-issued-at':String(Date.now()),...headers}};
 if(method==='PUT'){options.body=body;if(body instanceof ReadableStream)options.duplex='half';}
 return new Request('https://internal.example'+p,options);
}
test('no unauthorized processing or public route, no profile media, no list or delete',async()=>{
 const {env,calls,writes}=fake();
 for(const [request,code] of [[req(path('logo'),{auth:'wrong'}),401],[req(path('professional')),404],[req(path('logo')+'?x=1'),404],[req(path('logo'),{method:'GET'}),404],[req(path('logo'),{method:'DELETE'}),401],[req('/'),404]])assert.equal((await worker.fetch(request,env)).status,code);
 assert.equal(calls.length,0);assert.equal(writes.length,0);
});
test('rejects unsupported MIME, magic, dimensions and length before transformation',async()=>{
 const {env,calls}=fake();
 assert.equal((await worker.fetch(req(path('logo'),{type:'image/svg+xml'}),env)).status,415);
 assert.equal((await worker.fetch(req(path('logo'),{type:'image/png'}),env)).status,415);
 assert.equal((await worker.fetch(req(path('logo'),{headers:{'content-length':'3000000'}}),env)).status,413);
 assert.equal((await worker.fetch(req(path('logo'),{body:new Uint8Array(2*1024*1024+1)}),env)).status,413);
 env.IMAGES.info=async()=>({format:'image/jpeg',width:10000,height:10000});
 assert.equal((await worker.fetch(req(),env)).status,422);assert.equal(calls.length,0);
});
test('stores only bounded reencoded WebP with immutable version and verification metadata',async()=>{
 const {env,calls,writes,objects}=fake();
 const response=await worker.fetch(req(),env);assert.equal(response.status,201);
 const data=await response.json();assert.equal(data.key,id(1)+'/logo/'+id(2)+'.webp');assert.equal(data.bytes,tiny.length);assert.match(data.sha256,/^[0-9a-f]{64}$/);
 assert.deepEqual(calls,[[{width:384,height:384,fit:'scale-down'},{format:'image/webp',quality:88,anim:false}]]);
 assert.deepEqual(Buffer.from(writes[0].bytes),tiny);assert.equal(objects.size,1);
 const head=await worker.fetch(req(path('logo'),{method:'HEAD'}),env);assert.equal(head.status,200);assert.equal(head.headers.get('x-media-sha256'),data.sha256);assert.equal(head.headers.get('content-length'),String(tiny.length));
 assert.equal((await worker.fetch(req(),env)).status,409);assert.equal(objects.size,1);
});
test('strict RIFF rejects metadata, animation, unknown chunks and trailing data',async()=>{
 assert(cleanWebp(tiny));
 const alpha=Uint8Array.of(16,0,0,0,0,0,0,0,0,0);
 assert(cleanWebp(webp(chunk('VP8X',alpha),chunk('ALPH',[0]),chunk('VP8 ',[0]))));
 const bad=[webp(chunk('VP8L',[47]),chunk('EXIF',[1])),webp(chunk('VP8L',[47]),chunk('XMP ',[1])),webp(chunk('VP8L',[47]),chunk('ICCP',[1])),webp(chunk('ANIM',[1]),chunk('VP8L',[47])),webp(chunk('VP8X',[2,0,0,0,0,0,0,0,0,0]),chunk('VP8L',[47])),Buffer.concat([tiny,Buffer.from([1])])];
 for(const bytes of bad){assert(!cleanWebp(bytes));const {env,writes}=fake([bytes]);assert.equal((await worker.fetch(req(),env)).status,502);assert.equal(writes.length,0);}
});
test('progressive fallback preserves output cap and stops after three attempts',async()=>{
 const tooBig=webp(chunk('VP8L',Buffer.alloc(310000)));
 const {env,calls,writes}=fake([tooBig,tiny]);
 assert.equal((await worker.fetch(req(path('local')),env)).status,201);assert.equal(calls.length,2);assert.deepEqual(calls.map(c=>[c[0].width,c[1].quality]),[[1200,84],[1200,74]]);assert.equal(writes[0].bytes.length,tiny.length);
 const all=fake([tooBig]);assert.equal((await worker.fetch(req(path('local')),all.env)).status,422);assert.equal(all.calls.length,3);assert.equal(all.writes.length,0);
});
test('storage failure returns generic response without internal details',async()=>{
 const {env}=fake();env.MEDIA.put=async()=>{throw Error('PRIVATE diagnostic');};
 const r=await worker.fetch(req(),env);assert.equal(r.status,502);assert.deepEqual(await r.json(),{error:'processing_failed'});
});
test('local photo preprocessor takes a 10MB source, scales and sends only small raster',async()=>{
 const oldDoc=globalThis.document,oldImage=globalThis.Image,attempts=[];
 globalThis.Image=class{naturalWidth=4000;naturalHeight=3000;set src(_){queueMicrotask(()=>this.onload());}};
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({drawImage(){}}),toBlob(cb,mime,q){attempts.push([this.width,this.height,mime,q]);cb(new Blob([new Uint8Array(180000)],{type:mime}));}})};
 try{const source=new Blob([new Uint8Array(10*1024*1024)],{type:'image/jpeg'}),out=await prepareLocalPhoto(source);
 assert.notEqual(out,source);assert(out.size<=MAX_LOCAL_PHOTO_BYTES);assert.deepEqual(attempts,[[1200,900,'image/webp',0.90]]);}
 finally{globalThis.document=oldDoc;globalThis.Image=oldImage;}
});

test('expired writes never transform; separate GC secret and switch, exact path and claim required',async()=>{
 const {env,calls,objects}=fake();
 assert.equal((await worker.fetch(req(path('logo'),{headers:{'x-media-issued-at':String(Date.now()-700000)}}),env)).status,409);assert.equal(calls.length,0);
 assert.equal((await worker.fetch(req(),env)).status,201);
 const gcSecret='separate-test-gc-secret-not-a-real-secret';
 const remove=(auth=gcSecret,token=id(9))=>req(path('logo'),{method:'DELETE',auth,headers:{'x-media-gc-token':token}});
 env.MEDIA_GC_SECRET=gcSecret;
 assert.equal((await worker.fetch(remove(),env)).status,401);
 env.MEDIA_GC_ENABLED='true';
 assert.equal((await worker.fetch(remove(secret),env)).status,401);
 assert.equal((await worker.fetch(remove(gcSecret,'invalid'),env)).status,400);assert.equal(objects.size,1);
 assert.equal((await worker.fetch(remove(),env)).status,204);assert.equal(objects.size,0);
 assert.equal((await worker.fetch(remove(),env)).status,204);
});
