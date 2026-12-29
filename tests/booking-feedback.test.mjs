import test from 'node:test';
import assert from 'node:assert/strict';
import {contactErrors,mailStatus} from '../app/js/booking-feedback.js';
test('contact requirements: mandatory reservations and optional walk-in',()=>{
 assert.equal(contactErrors('Juli','2481190','').phone,'Faltan 3 dígitos.');
 assert.ok(contactErrors('Juli','2481190123','bad').email);
 assert.deepEqual(contactErrors('Juli','2481190123','test@example.invalid'),{name:'',phone:'',email:''});
 assert.deepEqual(contactErrors('','','',{optional:true}),{name:'',phone:'',email:''});
 assert.ok(contactErrors('','12','',{optional:true}).phone);
});
test('delivery status does not pretend a failed email was delivered',()=>{
 assert.match(mailStatus({sent:false,reason:'qa_delivery_disabled'}),/no enviado/i);
 assert.match(mailStatus({sent:true}),/enviada/);
});
test('reject email with multiple @ characters',()=>{
 assert.ok(contactErrors('Nombre','1234567890','a@b@example.invalid').email);
});

test('manual appointment requires name and phone but accepts no email; walk-in allows no contact',()=>{
 const manual={emailOptional:true};
 assert.deepEqual(contactErrors('Juli','2481190123','',manual),{name:'',phone:'',email:''});
 assert.ok(contactErrors('','2481190123','',manual).name);
 assert.ok(contactErrors('Juli','','',manual).phone);
 assert.ok(contactErrors('Juli','2481190123','bad',manual).email);
 assert.ok(contactErrors('Juli','2481190123','').email);
 assert.deepEqual(contactErrors('','','',{optional:true}),{name:'',phone:'',email:''});
});
