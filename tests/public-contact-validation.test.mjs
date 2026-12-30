import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {contactErrors,fieldFeedback,pendingButton} from '../app/js/booking-feedback.js';

test('public contact requires name, ten digits and valid email',()=>{
 assert.deepEqual(contactErrors('Guillermo','2221234567','memo@example.com'),{name:'',phone:'',email:''});
 assert.match(contactErrors('Guillermo','2221234','memo@example.com').phone,/Faltan 3/);
 assert.match(contactErrors('Guillermo','22212345678','memo@example.com').phone,/10 dígitos/);
 assert.ok(contactErrors('Guillermo','2221234567','memo@').email);
 assert.ok(contactErrors('Guillermo','2221234567','').email);
 assert.ok(contactErrors('','2221234567','memo@example.com').name);
 assert.equal(contactErrors('Guillermo','222 123 4567','memo@example.com').phone,'');
});
test('public UI uses live feedback and submit guard',()=>{
 const s=readFileSync(new URL('../app/js/public.js',import.meta.url),'utf8');
 assert.match(s,/data-testid="confirm-booking" data-check-visible="1" disabled/);
 assert.match(s,/addEventListener\('input',updatePublicValidation\)/);
 assert.match(s,/addEventListener\('change',updatePublicValidation\)/);
 assert.match(s,/button.disabled=Object.values\(err\).some\(Boolean\)/);
 assert.match(s,/const validation=contactErrors\(name,phone,emailInput/);
 assert.match(s,/pendingButton\(button,button.hasAttribute\('data-confirm'\)\?'Confirmando cita…'/);
});
test('two public entrypoints load shared validation styling and the current module',()=>{
 for(const name of ['../reservar.html','../app/reservar.html']){
  const s=readFileSync(new URL(name,import.meta.url),'utf8');
  assert.match(s,/styles\.css\?v=/);assert.match(s,/public\.js\?v=[a-f0-9]{10}/);
 }
});

test('reactive validator disables until every contact is valid, then re-disables on edits',()=>{
 const source=readFileSync(new URL('../app/js/public.js',import.meta.url),'utf8');
 const fn=source.slice(source.indexOf('function updatePublicValidation()'),source.indexOf("document.getElementById('app').addEventListener('input',updatePublicValidation)"));
 const name={value:''},phone={value:''},email={value:''},button={disabled:false},messages=new Map();
 const document={getElementById:id=>({'c-name':name,'c-phone':phone,'c-email':email})[id],querySelector:()=>button};
 const validate=Function('document','contactErrors','fieldFeedback','appointmentBusy',fn+';return updatePublicValidation;')(document,contactErrors,(el,msg)=>messages.set(el,msg),false);
 validate();assert.equal(button.disabled,true);
 name.value='Guillermo';phone.value='2221234';email.value='memo@';validate();
 assert.equal(button.disabled,true);assert.match(messages.get(phone),/Faltan 3/);assert.ok(messages.get(email));
 phone.value='2221234567';email.value='memo@example.com';validate();assert.equal(button.disabled,false);
 email.value='';validate();assert.equal(button.disabled,true);
});
