import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSettings,validateProfile,validateBrand,renderSettings,mountSettingsManager} from '../app/js/team/settings-panel.js';
import {knownLogoPath,uploadSpec,prepareLogo,MAX_LOGO_BYTES} from '../app/js/team/brand-media.js';
import {roleAvatar,roleBadge} from '../app/js/team/role-avatar.js';
import {createTeamAccess} from '../app/js/team/connection.js';
import {mountAdmin} from '../app/js/team/panel.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const bid=id(1),uid=id(2),member={id:bid,slug:'qa',name:'Negocio',role:'admin',suspended:false};
const version='2026-12-24T12:00:00.987654+00:00',next='2026-12-24T12:01:00.123456+00:00';
const profile=new Set(['business.profile']),brand=new Set(['business.brand']),both=new Set([...profile,...brand]);
const path=bid+'/logo.png',newPath=bid+'/team-'+id(3)+'.webp';
const raw={id:bid,name:'Negocio <img>',slug:'qa',giro_id:'salon',updated_at:version,read_only:false,address:'Dirección <script>',lat:19.01,lng:-98.20,whatsapp:'1234567890',brand_color:'#abcdef',logo_path:path,private:'PRIVATE'};
const record=projectSettings(raw,bid,both);
test('settings projection separates profile and brand and never retains unrelated data',()=>{
 const p=projectSettings(raw,bid,profile),b=projectSettings(raw,bid,brand);
 assert(!Object.hasOwn(p,'brand'));assert(!Object.hasOwn(b,'profile'));assert(!Object.hasOwn(record,'private'));
 assert.throws(()=>projectSettings(raw,id(99),both));
 assert.throws(()=>projectSettings({...raw,lat:null},bid,profile));
 assert.equal(projectSettings({...raw,logo_path:id(99)+'/logo.png'},bid,brand).brand.path,null);
 const phtml=renderSettings({record,perms:profile}),bhtml=renderSettings({record,perms:brand});
 assert(!phtml.includes('Color y logo'));assert(!bhtml.includes('1234567890'));assert(!bhtml.includes('Dirección'));
 assert(!phtml.includes('<script>'));assert(!phtml.includes('<img>'));assert(!bhtml.includes('PRIVATE'));
});
test('profile enforces MX phone, paired coordinates, tenant/version and no URL mutation',()=>{
 assert.deepEqual(validateProfile({name:raw.name,address:raw.address,phone:raw.whatsapp,lat:'19.01',lng:'-98.20'},bid,version),{bid,expected:version,name:raw.name,address:raw.address,phone:raw.whatsapp,lat:19.01,lng:-98.2});
 const d={name:' Negocio ',address:' ',phone:'',lat:'',lng:''};
 assert.deepEqual(validateProfile(d,bid,version),{bid,expected:version,name:'Negocio',address:'',phone:'',lat:null,lng:null});
 for(const bad of [{name:''},{phone:'123'},{lat:'95',lng:'0'},{lat:'0',lng:''},{lat:'Infinity',lng:'1'}])assert.throws(()=>validateProfile({...d,...bad},bid,version));
 assert.throws(()=>validateProfile(d,bid,'invalid'));
});
test('brand uses explicit keep, attach and detach; only tenant version path can attach',()=>{
 assert.deepEqual(validateBrand({action:'keep',color:null},bid,version),{bid,expected:version,color:null,action:'keep',path:null});
 assert.deepEqual(validateBrand({action:'attach',color:'#abcdef'},bid,version,newPath),{bid,expected:version,color:'#abcdef',action:'attach',path:newPath});
 assert.throws(()=>validateBrand({action:'attach',color:null},bid,version,path));
 assert.throws(()=>validateBrand({action:'attach',color:null},bid,version,id(77)+'/team-'+id(3)+'.webp'));
 assert.throws(()=>validateBrand({action:'detach',color:null},bid,version,newPath));
 assert.throws(()=>validateBrand({action:'keep',color:'red'},bid,version));
 assert(knownLogoPath(bid,path));assert(!knownLogoPath(bid,bid+'/../logo.png'));
});
test('read-only, no profile-photo picker, approved logo-only form',()=>{
 assert(!renderSettings({record:{...record,readOnly:true},perms:both}).includes('data-tb-brand'));
 const html=renderSettings({record,perms:brand,mode:'brand',draft:{action:'keep',color:null}});
 assert.equal((html.match(/type="file"/g)||[]).length,1);
 assert(html.includes('Elegir logo'));assert(html.includes('optimiza automáticamente'));
 assert(!html.includes('10 MB'));assert(!html.includes('tv-price'));
});
test('approved avatar mapping uses only static glyphs and fixed sized markup',()=>{
 assert.deepEqual(['barberia','salon','unas'].map(g=>roleBadge('professional',g)),['scissors','hair-dryer','role-nails']);
 assert.equal(roleBadge('admin','salon'),'sliders-horizontal');assert.equal(roleBadge('owner','unas'),'role-star');
 assert.equal(roleBadge('professional',null),null);assert.equal(roleBadge('professional','constructor'),null);
 const h=roleAvatar('professional','unas',40);assert(h.includes('role-person')&&h.includes('role-badge')&&h.includes('--role-size:40px'));assert(!h.includes('<img')&&!h.includes('type="file"'));
 assert(!roleAvatar('professional','unknown',-1).includes('role-badge'));
});
test('logo upload rejects originals and unsupported media, uses immutable same-tenant key',async()=>{
 const blob=new Blob(['test'],{type:'image/webp'});
 assert.deepEqual(uploadSpec(bid,id(3),blob),{path:newPath,options:{upsert:false,contentType:'image/webp',cacheControl:'3600'}});
 assert.throws(()=>uploadSpec(bid,id(3),new Blob([new Uint8Array(MAX_LOGO_BYTES+1)],{type:'image/png'})));
 assert.throws(()=>uploadSpec(bid,id(3),new Blob(['x'],{type:'image/svg+xml'})));
 const calls=[],a=createTeamAccess(async()=>({storage:{from(bucket){calls.push(bucket);return {upload:async(...args)=>{calls.push(args);return {data:{path:newPath}};}};}}}),'https://example.supabase.co');
 assert.equal(await a.uploadTeamLogo({bid,id:id(3),blob}),newPath);
 assert.deepEqual(calls,['logos',[newPath,blob,{upsert:false,contentType:'image/webp',cacheControl:'3600'}]]);
 assert.equal(a.logoPublicUrl(bid,path),'https://example.supabase.co/storage/v1/object/public/logos/'+path);
 assert.equal(a.logoPublicUrl(bid,id(55)+'/logo.png'),null);
});
test('a large source file is decoded locally, scaled, re-encoded and never returned as original bytes',async()=>{
 const oldDoc=globalThis.document,oldImage=globalThis.Image,attempts=[];
 const large=new Blob([new Uint8Array(10*1024*1024)],{type:'image/jpeg'});
 globalThis.Image=class{constructor(){this.naturalWidth=4000;this.naturalHeight=3000;}set src(v){queueMicrotask(()=>this.onload());}};
 const canvas={width:0,height:0,getContext:()=>({drawImage(){}}),toBlob(cb,type,quality){attempts.push([this.width,this.height,type,quality]);cb(new Blob([new Uint8Array(type==='image/webp'?MAX_LOGO_BYTES+1:24000)],{type}));}};
 globalThis.document={createElement:()=>canvas};
 try{
  const b=await prepareLogo(large);assert.notEqual(b,large);assert.equal(b.size,24000);assert.equal(b.type,'image/jpeg');
  assert.deepEqual(attempts,[[384,288,'image/webp',0.88],[384,288,'image/jpeg',0.88]]);
  await assert.rejects(prepareLogo(new Blob(['x'],{type:'image/svg+xml'})));
 }finally{globalThis.document=oldDoc;globalThis.Image=oldImage;}
});
test('settings RPC adapters use exact arguments and separate mutations',async()=>{
 const calls=[],a=createTeamAccess(async()=>({rpc:async(name,args)=>{calls.push([name,args]);return {data:null,error:null};}}));
 await a.settings(bid);await a.saveProfile(validateProfile({name:raw.name,address:raw.address,phone:raw.whatsapp,lat:raw.lat,lng:raw.lng},bid,version));
 await a.saveBrand(validateBrand({action:'keep',color:null},bid,version));
 assert.deepEqual(calls,[['team_admin_settings',{p_bid:bid}],['team_admin_save_profile',{p_bid:bid,p_expected:version,p_name:raw.name,p_address:raw.address,p_lat:19.01,p_lng:-98.2,p_phone:raw.whatsapp}],['team_admin_save_brand',{p_bid:bid,p_expected:version,p_color:null,p_logo_action:'keep',p_path:null}]]);
});
const tick=()=>new Promise(r=>setImmediate(r));
function ui(){
 const handlers={},fields={};const root={innerHTML:'',querySelector:k=>({value:fields[k]??'',checked:fields[k]===true}),addEventListener:(k,fn,opts)=>{(handlers[k]??=[]).push({fn,signal:opts?.signal});}};
 const click=async(attr,dataset={})=>{for(const h of [...(handlers.click||[])])if(!h.signal?.aborted)await h.fn({target:{closest:()=>({dataset,hasAttribute:k=>k===attr})}});};
 const change=async(target)=>{for(const h of [...(handlers.change||[])])if(!h.signal?.aborted)await h.fn({target});};
 return {root,fields,click,change};
}
const pr=p=>({suspended:false,permissions:[...p].map(key=>({key,effective:true}))});
test('profile save independently updates data, exact timestamp and no brand changes',async()=>{
 const {root,fields,click}=ui();let oldDoc=globalThis.document,state=raw,writes=0;
 globalThis.document={addEventListener(){}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(profile),settings:async()=>state,saveProfile:async p=>{
  writes++;assert.deepEqual(p,{bid,expected:version,name:'Nuevo',address:'Calle nueva',phone:'1234567890',lat:null,lng:null});
  state={...raw,name:p.name,address:p.address,whatsapp:p.phone,lat:p.lat,lng:p.lng,updated_at:next};return state;
 }}};
 try{
  mountSettingsManager({root,data,member,userId:uid,onBack(){}});await tick();assert(!root.innerHTML.includes('data-tb-brand'));
  await click('data-tb-profile');Object.assign(fields,{'#tb-name':'Nuevo','#tb-address':'Calle nueva','#tb-phone':'1234567890','#tb-lat':'','#tb-lng':''});
  await click('data-tb-profile-save');assert.equal(writes,1);assert(root.innerHTML.includes('Perfil guardado'));assert(root.innerHTML.includes('Calle nueva'));
 }finally{globalThis.document=oldDoc;}
});
test('logo selection stays local until save; immutable upload then attach with permission recheck',async()=>{
 const {root,fields,click,change}=ui();let oldDoc=globalThis.document,state=raw,uploads=0,writes=0,revoked=0;
 globalThis.document={addEventListener(){}};
 const blob=new Blob(['optimized'],{type:'image/webp'});
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(brand),settings:async()=>state,logoPublicUrl:()=> 'https://example.supabase.co/logo.png',uploadTeamLogo:async p=>{uploads++;assert.deepEqual(p,{bid,id:id(3),blob});return newPath;},saveBrand:async p=>{writes++;assert.deepEqual(p,{bid,expected:version,color:'#abcdef',action:'attach',path:newPath});state={...raw,logo_path:newPath,updated_at:next};return state;}}};
 try{
  mountSettingsManager({root,data,member,userId:uid,onBack(){},encodeLogo:async()=>blob,newId:()=>id(3),createPreview:()=> 'blob:local-preview',revokePreview:()=>revoked++});await tick();
  await click('data-tb-brand');Object.assign(fields,{'#tb-use-color':true,'#tb-color':'#abcdef'});
  await change({id:'tb-file',files:[{}]});assert.equal(uploads,0);assert(root.innerHTML.includes('Nuevo logo seleccionado'));assert(root.innerHTML.includes('blob:local-preview'));
  await click('data-tb-brand-save');assert.equal(uploads,1);assert.equal(writes,1);assert.equal(revoked,1);assert(root.innerHTML.includes('Marca guardada'));
 }finally{globalThis.document=oldDoc;}
});
test('revocation after upload prevents attachment; current logo is retained and UI warns about orphan',async()=>{
 const {root,fields,click,change}=ui();let oldDoc=globalThis.document,granted=both,uploads=0,writes=0;
 globalThis.document={addEventListener(){}};
 const blob=new Blob(['optimized'],{type:'image/webp'});
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(granted),settings:async()=>raw,logoPublicUrl:()=> 'https://example.supabase.co/logo.png',uploadTeamLogo:async()=>{uploads++;granted=profile;return newPath;},saveBrand:async()=>{writes++;throw Error('unexpected');}}};
 try{
  mountSettingsManager({root,data,member,userId:uid,onBack(){},encodeLogo:async()=>blob,newId:()=>id(3),createPreview:()=> 'blob:local-preview',revokePreview(){}});await tick();
  await click('data-tb-brand');Object.assign(fields,{'#tb-use-color':true,'#tb-color':'#abcdef'});await change({id:'tb-file',files:[{}]});await click('data-tb-brand-save');
  assert.equal(uploads,1);assert.equal(writes,0);assert(root.innerHTML.includes('no se confirmó como logo'));assert(!root.innerHTML.includes('data-tb-brand'));
 }finally{globalThis.document=oldDoc;}
});
test('brand-only access without agenda and detach is explicit and does not upload',async()=>{
 const {root,fields,click}=ui(),oldDoc=globalThis.document;let reads=0,state=raw,writes=0;
 globalThis.document={getElementById:()=>root,addEventListener(){},body:{dataset:{}},querySelector:()=>null,documentElement:{style:{setProperty(){}}}};
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(brand),settings:async()=>{reads++;return state;},logoPublicUrl:()=> 'https://example.supabase.co/logo.png',agenda:async()=>{throw Error('must not read agenda');},saveBrand:async p=>{writes++;assert.deepEqual(p,{bid,expected:version,color:null,action:'detach',path:null});state={...raw,logo_path:null,brand_color:null,updated_at:next};return state;}}};
 try{
  mountAdmin(data,member,uid);await tick();assert(root.innerHTML.includes('No tienes acceso a la agenda'));await click('data-team-manage-settings');await tick();assert.equal(reads,1);
  await click('data-tb-brand');fields['#tb-use-color']=false;await click('data-tb-detach');assert.equal(writes,0);assert(root.innerHTML.includes('Se quitará el logo'));
  await click('data-tb-brand-save');assert.equal(writes,1);assert(root.innerHTML.includes('Marca guardada'));
  await click('data-tb-back');await tick();assert(root.innerHTML.includes('No tienes acceso a la agenda'));
 }finally{globalThis.document=oldDoc;}
});
