// Local browser smoke test, SDK entirely mocked. Never reaches Supabase.
import { createRequire } from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png'};
const server=createServer(async(req,res)=>{
 try{
  const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!path.startsWith(root+'/'))throw Error();
  const bytes=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true});
const fakeSdk=`
export function createClient() {
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const s=window.qa;
 const biz={id:id(2),slug:'qa-admin',name:'Negocio ficticio',role:'admin',suspended:false};
 return {
   auth:{getSession:async()=>({data:{session:{user:{id:id(9),email:'qa@example.invalid'}}},error:null}),signOut:async()=>({error:null})},
   from:()=>{s.ownerReads++;throw Error('Unexpected full table query')},
   rpc:async(name,args)=>{
     s.calls.push(name);
     if(name==='team_my_businesses')return {data:s.revoked?[]:[biz],error:null};
     if(name==='pro_my_invites'||name==='pro_my_locations')return {data:[],error:null};
     if(name==='team_my_invites')return {data:[],error:null};
     if(name==='agenda_notifications_feed')return {data:{unread:s.noticeRead?0:1,items:[{id:id(8),kind:'new',appointment_date:'2026-12-28',start_min:600,end_min:630,client_name:'Cliente aviso',service_name:'Corte',is_read:s.noticeRead===true}]},error:null};
     if(name==='agenda_notifications_ack'){if(args.p_bid!==biz.id||args.p_ids[0]!==id(8))throw Error('Wrong notification scope');s.noticeRead=true;return {data:{unread:0,items:[{id:id(8),kind:'new',appointment_date:'2026-12-28',start_min:600,end_min:630,client_name:'Cliente aviso',service_name:'Corte',is_read:true}]},error:null};}
     if(name==='team_read_permissions')return {data:{suspended:false,permissions:[{key:'agenda.view',effective:true},{key:'agenda.manage',effective:s.manage}]},error:null};
     if(name==='team_admin_agenda'&&s.networkError)return {data:null,error:{message:'Network error'}};
     if(name==='team_admin_agenda')return {data:{business:{id:biz.id,name:biz.name,giro_id:s.giro,read_only:false},appointments:[{id:id(4),client_name:s.clientName||'Cliente ficticio',staff_name:'Persona ficticia',staff_id:id(3),service_name:'Servicio ficticio',date:args.p_from,start_min:600,end_min:630,status:s.cancelled?'cancelada':'confirmada',updated_at:'2026-12-24T12:00:00Z',price_mxn:987654,code:'PRIVATE-CODE'}],staff:[{id:id(3),name:'Persona ficticia',active:true,color:'#1B4332'}],blocks:[]},error:null};
     if(name==='team_admin_cancel'){if(args.p_bid!==biz.id||args.p_appointment!==id(4))throw Error('Wrong arguments');if(!s.manage)return {error:{message:'No autorizado',code:'42501'}};s.cancelled=true;return {data:{status:'cancelada'},error:null};}
     throw Error('Unexpected RPC '+name);
   }
 };
}`;
try{
 for(const [giro,label] of [['barberia','Barberos'],['salon','Estilistas'],['unas','Manicuristas']]) {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.addInitScript(g=>{window.qa={giro:g,manage:true,revoked:false,cancelled:false,calls:[],ownerReads:0};
   const NativeDate=window.Date,fixed=NativeDate.parse('2026-12-29T14:00:00Z');
   window.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}};
   const interval=window.setInterval.bind(window);
   window.setInterval=(fn,ms,...args)=>{if(ms===45000)window.qa.tick=fn;return interval(fn,ms,...args);};},giro);
  await page.route('**/*',route=>{
   const url=route.request().url();
   if(url.startsWith(base+'/'))return route.continue();
   if(url.startsWith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm'))return route.fulfill({status:200,headers:{'content-type':'text/javascript','access-control-allow-origin':'*'},body:fakeSdk});
   return route.abort();
  });
  await page.goto(base+'/app/index.html?n=qa-admin');
  await page.getByText('Cliente ficticio',{exact:true}).waitFor();
  const skipTour=page.locator('[data-tour-skip]');
  await skipTour.waitFor({timeout:4000});
  await skipTour.click();
  assert(await page.getByText(label,{exact:true}).isVisible());
  assert.equal(await page.locator('.card[data-agenda-date][data-agenda-end="630"]').count(),1);
  assert(!(await page.locator('#app').innerText()).includes('987654'));
  assert(!(await page.locator('#app').innerHTML()).includes('PRIVATE-CODE'));
  if(giro==='barberia'){
   const bell=page.getByRole('button',{name:'Notificaciones, 1 sin leer',exact:true});
   await bell.waitFor();await bell.click();
   await page.getByText('Nueva reservación',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Marcar visibles como leídas',exact:true}).click();
   await page.getByText('0 sin leer',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Cerrar notificaciones'}).click();
   assert(await page.getByRole('button',{name:'Notificaciones',exact:true}).isVisible());
   const refresh=page.getByRole('button',{name:'Actualizar agenda',exact:true});
   assert(await refresh.isVisible());
   await page.evaluate(()=>{window.qa.clientName='Cita nueva';window.qa.tick();});
   await page.getByText('Cita nueva',{exact:true}).waitFor();
   await page.evaluate(()=>{window.qa.clientName='Cliente ficticio';});
   await refresh.click();
   await page.getByText('Cliente ficticio',{exact:true}).waitFor();
   await page.getByText('Agenda actualizada',{exact:true}).waitFor();
   await page.evaluate(()=>{window.qa.networkError=true;});
   await refresh.click();
   await page.getByText('No se pudo actualizar. Intenta de nuevo.',{exact:true}).waitFor();
   assert(await page.getByText('Cliente ficticio',{exact:true}).isVisible());
   await page.evaluate(()=>{window.qa.networkError=false;});
  }
  await page.getByRole('button',{name:'Cancelar cita',exact:true}).click();
  if(giro==='barberia'){
   const before=await page.evaluate(()=>window.qa.calls.length);
   await page.evaluate(()=>window.qa.tick());
   assert.equal(await page.evaluate(()=>window.qa.calls.length),before);
   assert(await page.getByRole('button',{name:'Confirmar cancelación',exact:true}).isVisible());
  }
  await page.getByRole('button',{name:'Confirmar cancelación',exact:true}).click();
  await page.getByText('Cancelada',{exact:true}).waitFor();
  assert.equal(await page.locator('.card.cancel[data-agenda-ended]').count(),0);
  assert.equal(await page.evaluate(()=>window.qa.ownerReads),0);
  await page.evaluate(()=>{window.qa.revoked=true});
  await page.getByRole('button',{name:'Actualizar agenda',exact:true}).click();
  await page.getByText('No se pudo abrir la agenda o tu acceso cambió.',{exact:true}).waitFor();
  assert.equal(await page.getByText('Cliente ficticio',{exact:true}).count(),0);
  console.log('PASS browser: '+giro+' role route, existing styles, cancel, revoke/clear, no owner table reads');
  await page.close();
 }

 // Shared elapsed styling: past, ongoing, future and cancelled are distinct; no status change.
 const tp=await browser.newPage({viewport:{width:390,height:844}});
 await tp.route(base+'/time-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/app/styles.css"><main id="time-test"></main>'}));
 await tp.goto(base+'/time-fixture');
 const timeTest=await tp.evaluate(async()=>{
  const {appointmentTimeEnded,appointmentTimeAttributes,refreshElapsedCards}=await import('/app/js/agenda-time.js');
  const now={date:'2026-12-29',minute:840};
  const root=document.getElementById('time-test');
  const row=(id,end,status,cls='card')=>'<button id="'+id+'" class="'+cls+(status==='cancelada'?' cancel':'')+'" data-status="'+status+'"'+appointmentTimeAttributes('2026-12-29',end,status,now)+'><span class="c">Cita</span></button>';
  root.innerHTML=row('past','11:00','confirmada')+row('ongoing',870,'confirmada')+row('future',960,'confirmada')+row('cancelled',630,'cancelada')+row('weekly',660,'confirmada','witem');
  const el=id=>document.getElementById(id);
  const before=[...root.children].map(x=>x.dataset.agendaEnded||null);
  const bgcolor=getComputedStyle(el('past')).backgroundColor;
  const futurecolor=getComputedStyle(el('future')).backgroundColor;
  const underline=getComputedStyle(el('past').querySelector('.c')).textDecorationLine;
  refreshElapsedCards(root,{date:'2026-12-29',minute:870});
  return {before,distinct:bgcolor!==futurecolor,underline,after:el('ongoing').dataset.agendaEnded,unchanged:el('past').dataset.status,prev:appointmentTimeEnded('2026-12-28',1440,'confirmada',now),next:appointmentTimeEnded('2026-12-30',1,'confirmada',now),edge:appointmentTimeEnded(now.date,'14:00','confirmada',now)};
 });
 assert.deepEqual(timeTest.before,['true','false','false',null,'true']);
 assert.equal(timeTest.distinct,true);assert.equal(timeTest.underline,'none');
 assert.equal(timeTest.after,'true');assert.equal(timeTest.unchanged,'confirmada');
 assert.equal(timeTest.prev,true);assert.equal(timeTest.next,false);assert.equal(timeTest.edge,true);
 await tp.close();
 console.log('PASS browser: elapsed cards and weekly appointments, cancelled distinct, time-only refresh');
 // Absence workflow: one decision at a time; no real email or WhatsApp calls.
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.route(base+'/absence-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app/styles.css"><body><div id="sheetbg" class="sheetbg" hidden></div></body></html>'}));
 await page.goto(base+'/absence-fixture');
 await page.evaluate(async()=>{
   const {openAbsenceManager}=await import('/app/js/absence-management.js');
   const original={id:'appt',date:'2099-06-15',start_min:540,staff_name:'Carlos',staff_id:'c',business_id:'b',service_name:'Corte',price:450,status:'confirmada'};
   const option={id:'opt',day:'2099-06-15',start_min:600,staff_name:'Luis',staff_id:'l',business_name:'Centro',business_id:'b',service_id:'s',service_name:'Corte',duration:30,price:450,available:true,rank:1};
   let item={id:'item',original,current:{...original},client_name:'Cliente ejemplo',has_email:true,whatsapp:'2221234567',outcome:'pending'};
   let releasedAt=null,elapsedArchive=false;
   const snapshot=()=>[{released_at:releasedAt,id:'case',staff_name:'Carlos',start_date:elapsedArchive?'2000-01-01':original.date,end_date:elapsedArchive?'2000-01-01':original.date,start_min:0,end_min:1440,items:[item]}];
   window.actions=[];
   const data={absenceList:async()=>snapshot(),absenceCandidates:async()=>[option],
     absenceRelease:async()=>{releasedAt=new Date().toISOString();item={...item,outcome:'external',finished_at:releasedAt};actions.push('release');return snapshot();},
     absenceOfferCreate:async()=>{item={...item,outcome:'proposal',mail:'pending',offer:{token:'a'.repeat(64),options:[option]}};actions.push('proposal');return snapshot();},
     absencePublicOffer:async()=>({status:'open',options:[option]}),
     sendAppointmentUpdate:async()=>{item.mail='sent';actions.push('mail');return {ok:true};},
     absenceManual:async args=>{actions.push(args.p_action);if(args.p_action==='choose'){item={...item,outcome:'rescheduled',current:{...original,start_min:600,staff_name:'Luis'},accepted:true,contacted_at:'now',contact_method:args.p_method};}if(args.p_action==='cancel'){item={...item,outcome:'cancelled',current:{...original,status:'cancelada'},contacted_at:null,accepted:false};}if(args.p_action==='contact')item.contacted_at='now';if(args.p_action==='finish')item.finished_at='now';return snapshot();}};
   window.openTest=()=>{releasedAt=null;elapsedArchive=false;item={id:'item',original,current:{...original},client_name:'Cliente ejemplo',has_email:true,whatsapp:'2221234567',outcome:'pending'};openAbsenceManager({data,bid:'b',staff:[],initialCase:'case'});};
   window.openElapsedTest=()=>{releasedAt=null;elapsedArchive=true;item={id:'item',original:{...original,date:'2000-01-01'},current:{...original,status:'cancelada'},client_name:'Cliente ejemplo',has_email:true,outcome:'cancelled',finished_at:'now',archived_elapsed:true};openAbsenceManager({data,bid:'b',staff:[]});};
   openTest();
 });
 const manager=page.locator('[data-absence-manager]');
 await manager.getByRole('button',{name:'Reasignar manualmente',exact:true}).click();
 await manager.getByText('Paso 3 de 4',{exact:true}).waitFor();
 await manager.locator('[data-absence-action="pick"]').click();
 assert.equal(await manager.locator('[data-absence-action="pick"]').getAttribute('aria-pressed'),'true');
 await manager.getByRole('button',{name:'Continuar',exact:true}).click();
 await manager.getByText('Paso 4 de 4',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>actions),[]);
 await manager.getByRole('button',{name:'Enviar opciones al cliente',exact:true}).click();
 await manager.getByRole('link',{name:'Enviar por WhatsApp'}).waitFor();
 assert.match(decodeURIComponent(await manager.getByRole('link',{name:'Enviar por WhatsApp'}).getAttribute('href')),/Luis · Centro · \$450/);
 assert.match(decodeURIComponent(await manager.getByRole('link',{name:'Enviar por WhatsApp'}).getAttribute('href')),/cita.html#ausencia=/);
 assert(await manager.getByText('Envío registrado',{exact:true}).isVisible());
 assert.equal(await manager.getByText('Confirmar contacto',{exact:true}).count(),0);
 await manager.getByRole('button',{name:'Registrar aceptación'}).click();
 await manager.locator('#abs-manual-method').selectOption('phone');
 await manager.getByRole('button',{name:'Confirmar aceptación y cambio'}).click();
 await manager.getByRole('button',{name:'Finalizar incidencia'}).waitFor();
 assert.equal(await manager.getByRole('button',{name:'Confirmar contacto',exact:true}).count(),0);
 await manager.getByRole('button',{name:'Finalizar incidencia'}).click();
 await manager.getByText('Finalizada',{exact:true}).waitFor();
 await page.evaluate(()=>openTest());
 await manager.getByRole('button',{name:'Cancelar cita',exact:true}).click();
 await manager.getByRole('button',{name:'Volver sin cancelar'}).click();
 assert.equal(await page.evaluate(()=>actions.includes('cancel')),false);
 await manager.getByRole('button',{name:'Cancelar cita',exact:true}).click();
 await manager.getByRole('button',{name:'Confirmar cancelación'}).click();
 await manager.getByRole('link',{name:'Enviar por WhatsApp'}).waitFor();
 assert.match(decodeURIComponent(await manager.getByRole('link',{name:'Enviar por WhatsApp'}).getAttribute('href')),/cancelamos tu cita/);
 await manager.locator('#abs-method').selectOption('whatsapp');
 await manager.getByRole('button',{name:'Confirmar contacto y finalizar'}).click();
 await manager.getByText('Finalizada',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(await page.evaluate(()=>actions),['proposal','mail','choose','mail','finish','cancel','mail','contact','finish']);
 await page.evaluate(()=>openTest());
 page.once('dialog',dialog=>dialog.accept());
 await manager.getByRole('button',{name:'Registrar regreso'}).click();
 await manager.getByText('No hay ausencias pendientes',{exact:true}).waitFor();
 assert.equal(await manager.getByText('Gestiones pendientes',{exact:false}).count(),0);
 assert.equal(await manager.locator('.abs-history').getAttribute('open'),null);
 await manager.locator('.abs-history summary').click();
 await manager.locator('.abs-history-row').click();
 await manager.getByText('Cita original conservada',{exact:true}).waitFor();
 assert.equal(await manager.getByRole('button',{name:'Reasignar manualmente',exact:true}).count(),0);
 await page.evaluate(()=>openElapsedTest());
 await manager.getByText('No hay ausencias pendientes',{exact:true}).waitFor();
 assert.equal(await manager.getByText('Gestiones pendientes',{exact:false}).count(),0);
 await manager.locator('.abs-history summary').click();
 await manager.locator('.abs-history-row').click();
 await manager.getByText('Archivada · horario transcurrido',{exact:true}).waitFor();
 assert.equal(await manager.getByText('Falta avisar al cliente',{exact:false}).count(),0);
 assert.equal(await manager.getByRole('button',{name:'Reasignar manualmente',exact:true}).count(),0);
 await manager.getByRole('button',{name:'Consultar detalle',exact:true}).click();
 assert.equal(await manager.getByRole('link',{name:'Enviar por WhatsApp'}).count(),0);
 assert.equal(await manager.getByRole('button',{name:'Finalizar incidencia'}).count(),0);
 console.log('PASS browser: absence proposal, cancellation, automatic return, expired archives and compact history');
 await page.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
