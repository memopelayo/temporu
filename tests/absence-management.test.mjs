import test from 'node:test';
import assert from 'node:assert/strict';
import {absenceUrgency} from '../app/js/absence-management.js';
import {renderAppointmentUpdate} from '../supabase/functions/_shared/appointment-update-email.mjs';
import {normalizeNotifications,notificationPanel} from '../app/js/agenda-notifications.js';
const code='ABCD2345EFGH',token='a'.repeat(64),id='00000000-0000-4000-8000-000000000001';
const payload={business_name:'Atlas <script>',staff_name:'Luis',service_name:'Corte',date:'2026-12-28',start_min:600,price:250,reference:'ABC234',client_name:'Cliente <img>',code,token};
test('urgency is based on the original appointment in Mexico City',()=>{
 assert.equal(absenceUrgency({date:'2026-12-28',start_min:600},{date:'2026-12-28',minute:570}),'attention');
 assert.equal(absenceUrgency({date:'2026-12-28',start_min:600},{date:'2026-12-28',minute:571}),'urgent');
 assert.equal(absenceUrgency({date:'2026-12-29',start_min:600},{date:'2026-12-28',minute:600}),'normal');
});
test('proposal has only capability link, escaped names and latest availability warning',()=>{
 const mail=renderAppointmentUpdate('proposal',{...payload,options:[{...payload,day:'2026-12-28'}]},'https://temporu.com');
 assert.match(mail.html,new RegExp('/cita.html#ausencia='+token));
 assert.doesNotMatch(mail.html,/<script>|<img>|codigo=/);
 assert.match(mail.html,/Los horarios no están apartados/);
 assert.throws(()=>renderAppointmentUpdate('proposal',{...payload,token:'bad'},'https://temporu.com'));
});
test('every real change and cancellation shows original reference and before/after',()=>{
 for(const kind of ['change','cancelled']){
  const mail=renderAppointmentUpdate(kind,{...payload,before:{...payload,staff_name:'Carlos'}},'https://temporu.com');
  if(kind==='change'){assert.match(mail.html,/Carlos/);assert.match(mail.text,/Anterior:/);}
  assert.match(mail.html,/Luis/);assert.match(mail.html,/ABC234/);assert.match(mail.html,/codigo=ABCD2345EFGH/);
 }
});
test('absence notices are separate from regular appointments and escaped',()=>{
 const items=[{id,kind:'absence',title:'Ausencia',body:'Carlos <x>',is_read:false},{id,kind:'absence_accepted',is_read:false},{id,kind:'absence_response',is_read:false}];
 const feed=normalizeNotifications({unread:3,items});assert.equal(feed.items.length,3);
 const html=notificationPanel(feed,{showAlert:true,global:true});assert.match(html,/Cliente aceptó el cambio/);assert.match(html,/Cliente solicita otra alternativa/);assert.match(html,/Carlos &lt;x&gt;/);
});

import {proposalWhatsApp,cancellationWhatsApp,absenceMailStatus} from '../app/js/absence-management.js';
test('WhatsApp mirrors every offered option and links to live customer confirmation',()=>{
 const i={client_name:'Demo',original:{service_name:'Corte',date:'2026-12-28',start_min:540},offer:{token,options:[{day:'2026-12-28',start_min:630,staff_name:'Luis',business_name:'Centro',price:450},{day:'2026-12-29',start_min:720,staff_name:'Carlos',business_name:'Norte',price:500}]}};
 const msg=proposalWhatsApp(i,'https://temporu.com');
 assert.match(msg,/Luis · Centro · \$450/);assert.match(msg,/Carlos · Norte · \$500/);
 assert.match(msg,new RegExp('https://temporu.com/cita.html#ausencia='+token));assert.match(msg,/validan al confirmar/);
 assert.match(cancellationWhatsApp(i),/cancelamos tu cita/);
 assert.equal(absenceMailStatus({...i,has_email:false})[0],'Sin correo registrado');
 assert.equal(absenceMailStatus({...i,has_email:true,mail_reason:'example'})[0],'Correo deshabilitado para cita de muestra');
 assert.equal(absenceMailStatus({...i,has_email:true,mail:'sent'})[0],'Envío registrado');
});

test('compact proposal supports three sorted alternatives and live search',()=>{const mail=renderAppointmentUpdate('proposal',{...payload,options:[{...payload,day:'2026-12-29',start_min:700,staff_name:'Cris'},{...payload,day:'2026-12-28',start_min:650,staff_name:'Dani'},{...payload,day:'2026-12-28',start_min:630,staff_name:'Sam'}]},'https://temporu.com');assert.match(mail.html,/Elegir nuevo horario/);assert.match(mail.html,/busca otro horario/);assert.ok(mail.html.indexOf('Sam')<mail.html.indexOf('Dani'));assert.ok(mail.html.indexOf('Dani')<mail.html.indexOf('Cris'));});

test('direct rebooking mail and WhatsApp contain one live link without suggested slots',()=>{const mail=renderAppointmentUpdate('proposal',{...payload,direct_rebook:true,options:[]},'https://temporu.com');assert.match(mail.html,/Necesitamos cambiar tu cita/);assert.match(mail.html,/Elegir nuevo horario/);assert.doesNotMatch(mail.html,/Horarios propuestos/);const i={client_name:'Demo',original:{service_name:'Corte',date:'2026-12-28',start_min:540},offer:{token,direct_rebook:true,options:[]}};assert.match(proposalWhatsApp(i,'https://temporu.com'),/Consulta los horarios disponibles/);assert.doesNotMatch(proposalWhatsApp(i,'https://temporu.com'),/Te proponemos/);});
