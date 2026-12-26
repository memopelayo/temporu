import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
test('Pro commercial owner consent, activation and idempotent retry',async()=>{
 const server=createServer(async(req,res)=>{
  try{if(req.url.startsWith('/app/js/')){res.setHeader('Content-Type','text/javascript');res.end(await readFile(new URL('..'+req.url,import.meta.url)));}
  else{res.setHeader('Content-Type','text/html');res.end('<div id="owner"></div><div id="master"></div>');}}catch{res.statusCode=404;res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(async()=>{
   const m=await import('/app/js/team/pro-commercial.js');
   window.calls=[];window.model={plan:'barberia',status:'activo',expires:null,capacity:null,locations:0,admin_count:1,invite_count:1,draft_count:0,fingerprint:'snapshot',approved:false,admins:[{email:'admin@example.invalid'}]};
   const ownerData={proCommercialPreview:async()=>model,proCommercialApprove:async(b,f,a)=>{calls.push(['approve',b,f,a]);model.approved=a;}};
   const masterData={proCommercialPreview:async()=>model,proCommercialApply:async(args)=>{calls.push(['apply',args]);if(calls.filter(c=>c[0]==='apply').length===1)throw Error('Respuesta perdida');model.capacity=args.p_capacity;model.expires=args.p_expires;model.plan='pro';model.locations=1;}};
   window.mountMaster=()=>m.mountCommercialMaster(document.querySelector('#master'),masterData,'brand',()=>calls.push(['changed']));
   await m.mountCommercialOwner(document.querySelector('#owner'),ownerData,'brand');await mountMaster();
  });
  const owner=page.locator('#owner'),master=page.locator('#master');
  assert.equal(await master.getByRole('button',{name:'Guardar operación'}).isDisabled(),true);
  await owner.getByText('Solicitar cambio a Pro').click();
  assert.equal(await owner.getByRole('button',{name:'Autorizar cambio'}).isDisabled(),true);
  await owner.getByRole('checkbox').check();await owner.getByRole('button',{name:'Autorizar cambio'}).click();
  await owner.getByRole('button',{name:'Retirar autorización'}).waitFor();
  await owner.getByRole('button',{name:'Retirar autorización'}).click();
  await owner.getByRole('checkbox').check();await owner.getByRole('button',{name:'Autorizar cambio'}).click();
  await owner.getByRole('button',{name:'Retirar autorización'}).waitFor();
  await page.evaluate(()=>mountMaster());
  await master.getByLabel('Fecha de vencimiento').fill('2027-12-31');await master.getByLabel('Referencia administrativa (sin datos bancarios)').fill('QA-001');
  await master.getByRole('checkbox').check();await master.getByRole('button',{name:'Guardar operación'}).click();
  await master.getByText('Respuesta perdida').waitFor();await master.getByRole('button',{name:'Guardar operación'}).click();
  await master.getByText('Operación guardada.').waitFor();
  const calls=await page.evaluate(()=>window.calls);
  assert.deepEqual(calls.slice(0,3).map(c=>c[3]),[true,false,true]);
  const a=calls.filter(c=>c[0]==='apply').map(c=>c[1]);assert.equal(a.length,2);assert.deepEqual(a[0],a[1]);assert.equal(a[0].p_action,'activate');assert.equal(a[0].p_capacity,2);
  await page.evaluate(()=>mountMaster());await master.getByLabel('Operación', { exact: true }).selectOption('capacity');
  assert.equal(await master.getByLabel('Sucursales contratadas').inputValue(),'3');
  assert.equal(await master.getByLabel('Fecha de vencimiento').isDisabled(),true);
  await master.getByLabel('Operación', { exact: true }).selectOption('renew');
  assert.equal(await master.getByLabel('Sucursales contratadas').isDisabled(),true);
  assert.equal(await master.getByLabel('Fecha de vencimiento').isDisabled(),false);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
