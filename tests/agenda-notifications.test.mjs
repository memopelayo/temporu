import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeNotifications,notificationButton,notificationPanel} from '../app/js/agenda-notifications.js';
const id='00000000-0000-4000-8000-000000000001';
test('notification payload accepts only known event types and valid IDs',()=>{
 const result=normalizeNotifications({unread:2,items:[{id,kind:'new',is_read:false},{id,kind:'rescheduled',is_read:true},{id:'bad',kind:'new',is_read:false},{id,kind:'other',is_read:false}]});
 assert.equal(result.unread,2);assert.equal(result.items.length,2);
 assert.throws(()=>normalizeNotifications({unread:-1,items:[]}));
 assert.throws(()=>normalizeNotifications({unread:1,items:null}));
});
test('bell, unread count, real event labels and escaped text',()=>{
 assert.match(notificationButton(0),/agenda-notification-count" hidden/);
 assert.match(notificationButton(120),/99\+/);
 const html=notificationPanel({unread:1,items:[{id,kind:'cancelled',is_read:false,appointment_date:'2026-12-28',start_min:600,client_name:'<img onerror=alert(1)>',service_name:'Corte'}]});
 assert.match(html,/Cita cancelada/);
 assert.match(html,/Marcar visibles como leídas/);
 assert.doesNotMatch(html,/<img onerror=/);
 assert.match(html,/&lt;img/);
 assert.match(notificationPanel({unread:0,items:[]}),/Todavía no hay/);
});

test('announcement presentation is ready without emitting synthetic notifications',()=>{
 const row={id,kind:'announcement',is_read:false,title:'Novedad <script>',body:'Mensaje de Temporu\nNueva línea',event_at:'2026-12-28T10:30:00Z'};
 const payload=normalizeNotifications({unread:1,items:[row,null,{...row,body:null}]});
 assert.equal(payload.items.length,1);
 const html=notificationPanel(payload);
 assert.match(html,/kind-announcement/);
 assert.match(html,/Novedad &lt;script&gt;/);
 assert.match(html,/Mensaje de Temporu/);
 assert.doesNotMatch(html,/<script>/);
 assert.match(notificationButton(1),/has-unread/);
 assert.doesNotMatch(notificationButton(0),/has-unread/);
});

test('Pro supervisory alert is distinct from a booking and its action is optional',()=>{
 const item={id,kind:'alert',is_read:false,title:'Demanda <alta>',body:'Revisa el indicador',local_name:'Centro <1>',priority:'high',event_at:'2026-12-28T10:30:00Z'};
 const feed=normalizeNotifications({unread:1,items:[item,{...item,title:null}]});
 assert.equal(feed.items.length,1);
 const html=notificationPanel(feed,{global:true,showAlert:true});
 assert.match(html,/Centro &lt;1&gt; · Alta prioridad/);
 assert.match(html,/Demanda &lt;alta&gt;/);
 assert.match(html,/data-notifications-alert=/);
 assert.doesNotMatch(notificationPanel(feed),/data-notifications-alert=/);
 assert.match(notificationPanel({unread:0,items:[]},{global:true}),/alertas relevantes para tu función/);
});

test('internal notices identify the other actor and walk-ins; public notices identify the origin',()=>{
 const row={id,kind:'new',is_read:false,event_origin:'internal',actor_name:'<Hugo>',actor_role:'admin',appointment_source:'manual'};
 const render=r=>notificationPanel({unread:1,items:[r]});
 assert.match(render(row),/Nueva cita registrada/);
 assert.match(render(row),/&lt;Hugo&gt; · Administrador/);
 assert.match(render({...row,appointment_source:'sincita'}),/Atención sin cita registrada/);
 assert.match(render({...row,event_origin:'public'}),/Cliente · Liga pública/);
 assert.match(render({...row,event_origin:'public'}),/Nueva reservación/);
});

test('global agenda activity displays branch but is not an actionable alert',()=>{
 const row={id,kind:'agenda',title:'Nueva cita registrada',body:'Administrador',local_name:'Centro',is_read:false};
 const feed=normalizeNotifications({unread:1,items:[row]});
 assert.equal(feed.items.length,1);
 const html=notificationPanel(feed,{global:true,showAlert:true});
 assert.match(html,/Centro/);assert.match(html,/Nueva cita registrada/);assert.doesNotMatch(html,/Ver alerta/);
});
