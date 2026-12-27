import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountProTokenSetup} from '../app/js/team/pro-invite-entry.js';
class Node {
 constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.classList={add(){}};this.dataset={};this.disabled=false;this.value='';}
 append(...items){for(const i of items){i.parent=this;this.children.push(i);}}
 replaceChildren(...items){this.children=[];this.append(...items);}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}
 setAttribute(k,v){this.attributes[k]=v;}
}
const install=()=>{globalThis.document={createElement:t=>new Node(t),head:new Node('head'),querySelector:()=>null};let next;globalThis.location={href:'https://example.invalid/app/?proInvite=abc#proToken=secret',replace:v=>{next=v}}; return {root:new Node('main'),redirect:()=>next};};
const all=(x)=>[x,...x.children.flatMap(all)];
const find=(x,t)=>all(x).find(n=>n.textContent===t);
const byLabel=(x,t)=>all(x).find(n=>n.attributes['aria-label']===t);
test('confirmed invitation rechecks transient failures without replaying credentials',async()=>{
 const {root}=install();let calls=0;const events=[],id='fake';
 await mountProTokenSetup(root,{
  proVerifyInviteToken:async()=>{events.push('verify');return {id:'user'}},
  proMyInvites:async()=>{events.push('list');if(++calls===1||calls===3)throw Error('network');return [{id,brand_name:'QA',role_name:'general_manager'}]},
  proSetInvitePassword:async()=>events.push('password')
 },{id,hash:'token'});
 await find(root,'Confirmar correo').onclick();
 assert.ok(find(root,'network'));
 await find(root,'Reintentar consulta').onclick();
 const first=byLabel(root,'Tu contraseña'),second=byLabel(root,'Repite tu contraseña');
 first.value=second.value='Example123';
 const form=all(root).find(x=>x.tag==='form');
 await form.onsubmit({preventDefault(){}});
 assert.equal(first.value,'');assert.equal(first.disabled,true);
 await form.onsubmit({preventDefault(){}});
 assert.ok(find(root,'Aceptar invitación'));
 assert.deepEqual(events,['verify','list','list','password','list','list']);
});
test('unavailable confirmed invitation gives exits and removes consumed-token action',async()=>{
 const {root,redirect}=install();let signedOut=false;
 await mountProTokenSetup(root,{proVerifyInviteToken:async()=>({id:'user'}),proMyInvites:async()=>[],signOut:async()=>{signedOut=true;}},{id:'fake',hash:'token'});
 await find(root,'Confirmar correo').onclick();
 assert.equal(find(root,'Confirmar correo'),undefined);
 assert.ok(find(root,'Ir a mi agenda'));
 await find(root,'Cambiar de cuenta').onclick();
 assert.equal(signedOut,true);assert.equal(redirect(),'https://example.invalid/app/?proSkipInvites=1');
});