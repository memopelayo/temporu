import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');

test('Pro dashboard owner, manager and local admin: scope, finance, CSV and stale responses',async()=>{
 const server=createServer(async(req,res)=>{
  try{
   if(req.url.startsWith('/app/js/')||req.url==='/app/styles.css'){res.setHeader('Content-Type',req.url.endsWith('.css')?'text/css':'text/javascript');res.end(await readFile(new URL('..'+req.url,import.meta.url)));}
   else{res.setHeader('Content-Type','text/html');res.end('<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/app/styles.css"><main id="app" class="pad"></main>');}
  }catch{res.statusCode=404;res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
  const visual=async label=>{if(process.env.GITHUB_ACTIONS==='true'){const bytes=await page.screenshot({type:'jpeg',quality:50,animations:'disabled'});console.log('PRO_VISUAL_'+label+'='+bytes.toString('base64'));}};
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(async()=>{
   const {mountProDashboard,mountProEntry}=await import('/app/js/team/pro-dashboard.js');
   const root=document.querySelector('#app');
   const rows=[{id:'brand',name:'Principal',confirmed:2,cancelled:1,professionals:2,previous_count:1,value:500,previous_value:250,today_confirmed:2,today_elapsed:1,today_upcoming:1,today_cancelled:1,today_occupancy:{availableMinutes:480,reservedMinutes:60}},
   {id:'local',name:'Centro',confirmed:1,cancelled:0,professionals:1,previous_count:1,value:350,previous_value:300,today_confirmed:1,today_elapsed:0,today_upcoming:1,today_cancelled:0,today_occupancy:{availableMinutes:240,reservedMinutes:30}}];
   window.calls=[];window.pending=[];window.hold=false;window.failNext=false;
   window.makeReport=(args,finance,exporting,label=null)=>{
    const selected=rows.filter(r=>!args.p_local||r.id===args.p_local).map(r=>{const result={...r};if(!finance){delete result.value;delete result.previous_value;}if(label)result.name=label;return result;});
    return {from:args.p_from,to:args.p_to,today:args.p_to,finance,export:exporting,locations:selected,
     trend:selected.map(r=>({business_id:r.id,period_month:args.p_to.slice(0,7)+'-01',confirmed:r.confirmed,...(finance?{value:r.value}:{})})),
     breakdown:selected.map(r=>({business_id:r.id,kind:'staff',label:'=2+2',confirmed:r.confirmed,...(finance?{value:r.value}:{})}))};
   };
   window.mount=(role,perms,fin,exp)=>{
    window.calls=[];window.pending=[];window.hold=false;window.failNext=false;
    const locals=role==='local_admin'?rows.filter(r=>r.id==='local'):rows;
    const scope=locals.map(r=>({brand_id:'brand',local_id:r.id,local_name:r.name,brand_name:'QA brand',slug:r.id,role_name:role,permissions:perms}));
    const data={signOut:async()=>{},proDashboard:async args=>{
     calls.push({...args});
     if(window.failNext){window.failNext=false;throw Error('Consulta temporalmente no disponible');}
     if(window.hold)return new Promise(resolve=>pending.push({args,resolve,fin,exp}));
     return makeReport(args,fin,exp);
    }};
    mountProDashboard(root,data,scope);
   };
   window.invalid=()=>mountProEntry(root,{signOut:async()=>{}},[{brand_id:'brand',brand_name:'QA brand'}],'forbidden','qa-user');
  });
  await page.evaluate(()=>mount('owner',['appointments','statistics','finance','export'],true,true));
  await page.getByRole('heading',{name:'Resumen global'}).waitFor();
  await page.getByText('Valor de citas confirmadas',{exact:true}).waitFor();
  assert.equal(await page.locator('.pro-kpis').getByText('$850',{exact:true}).count(),1);
  assert.equal(await page.locator('.pro-trend-row').count(),1);
  assert.equal(await page.locator('.pro-trend-row').getByText('3 citas',{exact:true}).count(),1);
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.pro-kpis')).display==='grid');
  assert.equal(await page.getByRole('button',{name:'Ejecutiva'}).getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.pro-kpis').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await visual('OWNER_MOBILE');
  await page.setViewportSize({width:1280,height:900});
  await visual('OWNER_DESKTOP');
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.getByText('Por sucursal',{exact:true}).count(),1);
  await page.getByLabel('Sucursal').selectOption('local');
  await page.locator('.pro-kpi--value').getByText('$350',{exact:true}).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Principal',exact:true}).count(),0);
  const downloadReady=page.waitForEvent('download');
  await page.getByRole('button',{name:'Descargar reporte CSV'}).click();
  const download=await downloadReady;
  const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
  const csv=Buffer.concat(chunks).toString('utf8');
  assert.match(csv,/Valor MXN/);assert.match(csv,/"'=2\+2"/);assert.doesNotMatch(csv,/Principal/);
  assert.equal(await page.evaluate(()=>calls.at(-1).p_export),true);
  // Editing but not applying custom dates must not change the exported report.
  const displayed=await page.evaluate(()=>calls.at(-1));
  await page.getByLabel('Periodo').selectOption('custom');
  await page.getByLabel('Desde',{exact:true}).fill('2026-10-01');
  await page.getByLabel('Hasta',{exact:true}).fill('2026-12-31');
  const unapplied=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar reporte CSV'}).click();await unapplied;
  assert.deepEqual(await page.evaluate(()=>calls.at(-1)),displayed);
  await page.getByRole('button',{name:'Aplicar',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.pro-trend-row').length===3);
  assert.equal(await page.locator('.pro-trend-row').first().getByText('0 citas',{exact:true}).count(),1);
  assert.equal(await page.locator('.pro-trend-row').last().getByText('1 cita',{exact:true}).count(),1);
  // Reject invalid custom ranges without sending an RPC.
  const before=await page.evaluate(()=>calls.length);
  await page.getByLabel('Desde',{exact:true}).fill('2026-12-31');
  await page.getByLabel('Hasta',{exact:true}).fill('2026-10-01');
  await page.getByRole('button',{name:'Aplicar',exact:true}).click();
  await page.getByText('Elige un periodo válido de hasta 366 días.').waitFor();
  assert.equal(await page.evaluate(()=>calls.length),before);
  assert.equal(await page.getByRole('button',{name:'Descargar reporte CSV'}).count(),0);
  // Recover from a failed read without leaking the prior report.
  await page.evaluate(()=>{failNext=true;});
  await page.getByLabel('Periodo').selectOption('month');
  await page.getByText('Consulta temporalmente no disponible').waitFor();
  assert.equal(await page.locator('.pro-report').getAttribute('aria-busy'),'false');
  await page.getByRole('button',{name:'Reintentar',exact:true}).click();
  await page.locator('.pro-kpi--value').getByText('$350',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Reintentar',exact:true}).isVisible(),false);
  // Manager defaults to operational, cannot grant itself finance or export.
  await page.setViewportSize({width:1280,height:900});
  await page.evaluate(()=>mount('general_manager',['appointments','statistics'],false,false));
  await page.getByRole('heading',{name:'Gerencia general'}).waitFor();
  await page.getByText('Citas confirmadas hoy',{exact:true}).waitFor();
  await page.getByText('Citas con horario transcurrido',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Periodo').isVisible(),false);
  assert.equal(await page.getByRole('button',{name:'Operativa'}).getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.pro-kpis').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),3);
  await visual('MANAGER_DESKTOP');
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await visual('MANAGER_MOBILE');
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole('button',{name:'Ejecutiva'}).click();
  assert.equal(await page.getByLabel('Periodo').isVisible(),true);
  await page.getByText('Citas confirmadas',{exact:true}).waitFor();
  assert.equal(await page.getByText('Valor de citas confirmadas',{exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Descargar reporte CSV'}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Abrir Principal'}).count(),1);
  // Out-of-order asynchronous responses must not overwrite a newer selection.
  await page.evaluate(()=>{hold=true;});
  await page.getByLabel('Periodo').selectOption('quarter');
  await page.waitForFunction(()=>pending.length===1);
  await page.getByLabel('Periodo').selectOption('year');
  await page.waitForFunction(()=>pending.length===2);
  await page.evaluate(()=>{const p=pending[1];p.resolve(makeReport(p.args,p.fin,p.exp,'Respuesta nueva'));});
  await page.getByRole('heading',{name:'Respuesta nueva'}).first().waitFor();
  await page.evaluate(()=>{const p=pending[0];p.resolve(makeReport(p.args,p.fin,p.exp,'Respuesta antigua'));});
  await page.waitForFunction(()=>document.querySelector('#app').textContent.includes('Respuesta nueva'));
  assert.equal(await page.getByText('Respuesta antigua',{exact:true}).count(),0);
  // Branch admin is always scoped to the assigned location and cannot request root export.
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>mount('local_admin',['appointments','statistics','export'],false,true));
  await page.getByRole('heading',{name:'Tu sucursal',exact:true}).waitFor();
  await page.getByText('Citas confirmadas hoy',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Sucursal').isVisible(),false);
  assert.equal(await page.getByLabel('Periodo').isVisible(),false);
  await visual('LOCAL_MOBILE');
  assert.equal(await page.getByRole('button',{name:'Abrir Principal'}).count(),0);
  await page.setViewportSize({width:1280,height:900});await visual('LOCAL_DESKTOP');
  await page.setViewportSize({width:320,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>calls[0].p_local),'local');
  await page.getByRole('button',{name:'Ejecutiva'}).click();
  await page.getByRole('button',{name:'Descargar reporte CSV'}).waitFor();
  const readyLocal=page.waitForEvent('download');
  await page.getByRole('button',{name:'Descargar reporte CSV'}).click();
  const localDownload=await readyLocal;const localChunks=[];
  for await(const chunk of await localDownload.createReadStream())localChunks.push(chunk);
  const localCsv=Buffer.concat(localChunks).toString('utf8');
  assert.doesNotMatch(localCsv,/Valor MXN|Principal|350/);
  assert.equal(await page.evaluate(()=>calls.at(-1).p_local),'local');
  await page.evaluate(()=>mount('local_admin',['appointments'],false,false));
  await page.getByText('El dueño todavía no te ha autorizado a consultar estadísticas.').waitFor();
  assert.equal(await page.evaluate(()=>calls.length),0);
  await page.setViewportSize({width:1280,height:900});
  await page.evaluate(()=>{document.body.classList.add('owner');document.querySelector('#app').classList.add('app');document.querySelector('#app').classList.remove('pad');invalid();});
  await page.getByText('No tienes acceso a esta marca.').waitFor();
  assert.equal(await page.locator('#app').evaluate(e=>Math.round(e.getBoundingClientRect().left)),0);
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(async()=>{
   const {mountProAccess}=await import('/app/js/team/pro-access.js');const root=document.querySelector('#app');
   root.replaceChildren();mountProAccess(root,{proListAccess:async()=>[],proListInvites:async()=>[{id:'invite',email:'qa@example.invalid',local_id:'local',status:'pending',permissions:['statistics']}],proLocations:async()=>[{local_id:'local',name:'Centro'}]},'brand');
  });
  await page.getByText('Sin administradores activos; hay invitaciones pendientes.').waitFor();
  const pending=page.locator('.pro-card').filter({hasText:'qa@example.invalid'});
  assert.equal(await pending.getByText('Pendiente de aceptación').count(),1);
  assert.equal(await pending.getByText('Estadísticas',{exact:true}).count(),1);
  assert.equal(await page.getByLabel('Importes financieros').isDisabled(),true);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
