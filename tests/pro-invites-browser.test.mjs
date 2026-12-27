import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
test('Pro invitations and financial permissions on mobile',async()=>{
 const server=createServer(async(req,res)=>{
  try{if(req.url.startsWith('/app/js/')){res.setHeader('Content-Type','text/javascript');res.end(await readFile(new URL('..'+req.url,import.meta.url)));}
  else{res.setHeader('Content-Type','text/html');res.end('<div id="app"></div>');}}catch{res.statusCode=404;res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;try{browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.evaluate(async()=>{
 const {mountProAccess}=await import('/app/js/team/pro-access.js');
 window.events=[];const pending=[];
 const rows=[{user_id:'existing',email:'manager@example.invalid',local_id:null,seat:1,permissions:['statistics']}];
 const data={proListAccess:async()=>rows,proListInvites:async()=>pending,proLocations:async()=>[{local_id:'local',name:'Centro'}],proCreateInvite:async(a)=>{events.push(['invite',a]);pending.push({id:'pending',email:a.p_email,local_id:a.p_local,status:'pending'});},proDeliverInvite:async()=>{events.push(['delivery']);return{sent:true};},proGrantAccess:async(a)=>events.push(['grant',a]),team:{mfa:{list:async()=>({userId:'owner',verified:[{id:'factor',name:'Authenticator'}],pending:[]}),verify:async(...a)=>events.push(['mfa',...a]),assertIdentity:async()=>{}}}};
 mountProAccess(document.querySelector('#app'),data,'brand');
 });
 await page.getByText('Sin invitaciones pendientes.').waitFor();
 assert.equal(await page.getByLabel('Importes financieros').isDisabled(),true);
 await page.getByLabel('Correo').fill('new@example.invalid');await page.getByLabel('Rol y sucursal').selectOption('local');
 await page.getByLabel('Agenda y clientes').check();await page.getByRole('button',{name:'Crear invitación'}).click();
 await page.getByText('new@example.invalid').waitFor();await page.getByRole('button',{name:'Enviar correo'}).click();await page.getByText('Correo enviado.').waitFor();
 await page.getByRole('button',{name:'Editar',exact:true}).click();await page.getByLabel('Importes financieros').check();await page.getByRole('button',{name:'Guardar permisos'}).click();
 await page.getByRole('button',{name:'Cancelar',exact:true}).click();await page.getByText('Verificación cancelada.').waitFor();
 assert.equal(await page.evaluate(()=>events.filter(x=>x[0]==='grant').length),0);
 await page.getByRole('button',{name:'Guardar permisos'}).click();await page.getByLabel('Código de seis dígitos').fill('123456');await page.getByRole('button',{name:'Verificar y continuar'}).click();await page.getByText('Permisos actualizados.').waitFor();
 assert.deepEqual(await page.evaluate(()=>events.map(x=>x[0])),['invite','delivery','mfa','grant']);
 await page.evaluate(async()=>{
 const {mountProTokenSetup,readProInviteLink}=await import('/app/js/team/pro-invite-entry.js');
 const id='11111111-2222-3333-4444-555555555555',hash='a'.repeat(40);
 const parsed=readProInviteLink(location.origin+'/?proInvite='+id+'#proToken='+hash);
 window.inviteEvents=[];const data={proVerifyInviteToken:async()=>{inviteEvents.push('verify');return{id:'user'};},proSetInvitePassword:async()=>inviteEvents.push('password'),proMyInvites:async()=>[{id,brand_name:'Prueba',role_name:'general_manager'}],proAcceptInvite:async()=>{inviteEvents.push('accept');return 'brand';}};
 await mountProTokenSetup(document.querySelector('#app'),data,parsed);
 });
 assert.deepEqual(await page.evaluate(()=>inviteEvents),[]);
 await page.getByRole('button',{name:'Confirmar correo'}).click();await page.getByLabel('Tu contraseña',{exact:true}).fill('Example123');await page.getByLabel('Repite tu contraseña').fill('Mismatch123');await page.getByRole('button',{name:'Guardar contraseña'}).click();await page.getByText('Las contraseñas no coinciden.').waitFor();
 await page.getByLabel('Repite tu contraseña').fill('Example123');await page.getByRole('button',{name:'Guardar contraseña'}).click();await page.getByRole('button',{name:'Aceptar invitación'}).waitFor();
 assert.deepEqual(await page.evaluate(()=>inviteEvents),['verify','password']);
 await page.getByRole('button',{name:'Aceptar invitación'}).click();await page.waitForURL('**/?pro=brand');
 // The verification token is single-use. Retry the list, not the token, if a
 // confirmed session temporarily cannot retrieve the invite.
 await page.evaluate(async()=>{
  const {mountProTokenSetup}=await import('/app/js/team/pro-invite-entry.js');
  const id='11111111-2222-3333-4444-555555555555';
  window.retryEvents=[];let calls=0;
  await mountProTokenSetup(document.querySelector('#app'),{
   proVerifyInviteToken:async()=>{retryEvents.push('verify');return{id:'user'};},
   proMyInvites:async()=>{retryEvents.push('list');if(++calls===1||calls===3)throw Error('Consulta temporalmente no disponible');return [{id,brand_name:'Prueba',role_name:'general_manager'}];},
   proSetInvitePassword:async()=>retryEvents.push('password')
  },{id,hash:'a'.repeat(40)});
 });
 await page.getByRole('button',{name:'Confirmar correo'}).click();
 await page.getByText('Consulta temporalmente no disponible').waitFor();
 await page.getByRole('button',{name:'Reintentar consulta'}).click();
 await page.getByLabel('Tu contraseña',{exact:true}).fill('Example123');
 await page.getByLabel('Repite tu contraseña').fill('Example123');
 await page.getByRole('button',{name:'Guardar contraseña'}).click();
 await page.getByText('Consulta temporalmente no disponible').waitFor();
 assert.equal(await page.getByLabel('Tu contraseña',{exact:true}).isDisabled(),true);
 await page.getByRole('button',{name:'Reintentar consulta'}).click();
 await page.getByRole('button',{name:'Aceptar invitación'}).waitFor();
 assert.deepEqual(await page.evaluate(()=>retryEvents),['verify','list','list','password','list','list']);
 // If the verified recipient no longer has the invitation, offer safe exits:
 // no password form, no second token attempt, no dead end.
 await page.evaluate(async()=>{
  const {mountProTokenSetup}=await import('/app/js/team/pro-invite-entry.js');
  await mountProTokenSetup(document.querySelector('#app'),{
   proVerifyInviteToken:async()=>({id:'user'}),proMyInvites:async()=>[],signOut:async()=>{window.exitSignedOut=true;}
  },{id:'11111111-2222-3333-4444-555555555555',hash:'a'.repeat(40)});
 });
 await page.getByRole('button',{name:'Confirmar correo'}).click();
 await page.getByText('La invitación ya no está disponible.',{exact:false}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Confirmar correo'}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Ir a mi agenda'}).isVisible(),true);
 assert.equal(await page.getByRole('button',{name:'Cambiar de cuenta'}).isVisible(),true);
 await page.getByRole('button',{name:'Cambiar de cuenta'}).click();await page.waitForURL('**/?proSkipInvites=1');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
