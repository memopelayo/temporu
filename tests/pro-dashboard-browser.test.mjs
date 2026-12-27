import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');

test('Pro dashboard owner, manager and local admin: scope, finance, CSV and stale responses',async()=>{
 const server=createServer(async(req,res)=>{
  try{
   if(req.url.startsWith('/app/js/')){res.setHeader('Content-Type','text/javascript');res.end(await readFile(new URL('..'+req.url,import.meta.url)));}
   else{res.setHeader('Content-Type','text/html');res.end('<meta name="viewport" content="width=device-width, initial-scale=1"><main id="app"></main>');}
  }catch{res.statusCode=404;res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(async()=>{
   const {mountProDashboard,mountProEntry}=await import('/app/js/team/pro-dashboard.js');
   const root=document.querySelector('#app');
   const rows=[{id:'brand',name:'Principal',confirmed:2,cancelled:1,professionals:2,previous_count:1,value:500,previous_value:250,today_confirmed:2,today_elapsed:1,today_upcoming:1,today_cancelled:1,today_occupancy:{availableMinutes:480,reservedMinutes:60}},
   {id:'local',name:'Centro',confirmed:1,cancelled:0,professionals:1,previous_count:1,value:350,previous_value:300,today_confirmed:1,today_elapsed:0,today_upcoming:1,today_cancelled:0,today_occupancy:{availableMinutes:240,reservedMinutes:30}}];
   window.calls=[];window.pending=[];window.hold=false;
   window.makeReport=(args,finance,exporting,label=null)=>{
    const selected=rows.filter(r=>!args.p_local||r.id===args.p_local).map(r=>{const result={...r};if(!finance){delete result.value;delete result.previous_value;}if(label)result.name=label;return result;});
    return {from:args.p_from,to:args.p_to,today:args.p_to,finance,export:exporting,locations:selected,
     trend:selected.map(r=>({business_id:r.id,period_month:'2026-12-01',confirmed:r.confirmed,...(finance?{value:r.value}:{})})),
     breakdown:selected.map(r=>({business_id:r.id,kind:'staff',label:'=2+2',confirmed:r.confirmed,...(finance?{value:r.value}:{})}))};
   };
   window.mount=(role,perms,fin,exp)=>{
    window.calls=[];window.pending=[];window.hold=false;
    const locals=role==='local_admin'?rows.filter(r=>r.id==='local'):rows;
    const scope=locals.map(r=>({brand_id:'brand',local_id:r.id,local_name:r.name,brand_name:'QA brand',slug:r.id,role_name:role,permissions:perms}));
    const data={signOut:async()=>{},proDashboard:async args=>{
     calls.push({...args});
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
  assert.equal(await page.getByText('$850',{exact:true}).count(),1);
  assert.equal(await page.getByText('Por sucursal',{exact:true}).count(),1);
  await page.getByLabel('Sucursal').selectOption('local');
  await page.getByText('$350',{exact:true}).first().waitFor();
  assert.equal(await page.getByRole('heading',{name:'Principal',exact:true}).count(),0);
  const downloadReady=page.waitForEvent('download');
  await page.getByRole('button',{name:'Descargar reporte CSV'}).click();
  const download=await downloadReady;
  const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
  const csv=Buffer.concat(chunks).toString('utf8');
  assert.match(csv,/Valor MXN/);assert.match(csv,/"'=2\+2"/);assert.doesNotMatch(csv,/Principal/);
  assert.equal(await page.evaluate(()=>calls.at(-1).p_export),true);
  // Manager defaults to operational, cannot grant itself finance or export.
  await page.setViewportSize({width:1280,height:900});
  await page.evaluate(()=>mount('general_manager',['appointments','statistics'],false,false));
  await page.getByRole('heading',{name:'Gerencia general'}).waitFor();
  await page.getByText('Citas confirmadas hoy',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Ejecutiva'}).click();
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
  await page.getByRole('heading',{name:'Tu sucursal'}).waitFor();
  await page.getByText('Citas confirmadas hoy',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Sucursal').isVisible(),false);
  assert.equal(await page.getByRole('button',{name:'Abrir Principal'}).count(),0);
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
  await page.evaluate(()=>invalid());
  await page.getByText('No tienes acceso a esta marca.').waitFor();
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
