import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright'),root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const server=createServer(async(req,res)=>{try{let p=decodeURIComponent(new URL(req.url,'http://master.test').pathname);if(p.endsWith('/'))p+='index.html';const f=resolve(root,'.'+p);if(!f.startsWith(root+'/'))throw Error('path');const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(await readFile(f));}catch{res.destroy();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://master.test:'+server.address().port;
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const businesses=[{id:id(1),slug:'atlas',name:'Barbería Atlas',giro_id:'barberia',plan:'barberia',plan_status:'activo'},{id:id(2),slug:'luma',name:'Studio Luma',giro_id:'salon',plan:'solo',plan_status:'consulta'},{id:id(3),slug:'plaza',name:'Plaza Pro',giro_id:'barberia',plan:'pro',plan_status:'activo'}];
const queue={counts:{total:3,active:2,paused:1,renewals:1},pending:[{email:'cliente@ejemplo.invalid',state:'password',overdue:true,has_business:false}],attention:[{id:id(1),name:'Barbería Atlas',reason:'first_booking'}]};
const overview={businesses:[{id:id(2),test:true,eligible:true,paused:true}],system:{checked_at:'2026-12-30T06:00:00Z',db_bytes:2500000,incidents:1,mail_sent_today:4,mail_pending:2,mail_problem:1}};
const commercial={goal:10,actual:2,month:'2026-12',businesses:businesses.map((b,i)=>({id:b.id,name:b.name,created_on:'2026-12-26',renew_on:'2027-01-14',days_left:15,is_branch:i===2,is_test:i===1,official_expiry:false}))};
const sdk=`export function createClient(){const rows=${JSON.stringify(businesses)},queue=${JSON.stringify(queue)},overview=${JSON.stringify(overview)},commercial=${JSON.stringify(commercial)};return {auth:{getSession:async()=>({data:{session:{user:{id:'master-1',email:'master@ejemplo.invalid'},access_token:'tok'}},error:null})},rpc:async(name,args)=>{window.__masterCalls=(window.__masterCalls||[]).concat(name);if(name==='is_platform_master')return {data:true,error:null};if(name==='installer_businesses')return {data:rows,error:null};if(name==='installer_work_queue')return window.__queueFail?{data:null,error:{message:'No disponible'}}:{data:queue,error:null};if(name==='installer_operator_overview')return {data:overview,error:null};if(name==='master_panel_action'){if(args.p_action==='goal')commercial.goal=Number(args.p_payload.goal);return {data:{messages:[],payments:[],year_total:0,commercial},error:null};}if(name==='installer_operator_history')return {data:[],error:null};throw Error('unexpected write or RPC '+name);},functions:{invoke:async()=>({data:{ok:true,checkedAt:'2026-12-30T06:00:00Z',cloudflare:{ok:true},brevo:{ok:true,plans:[]}},error:null})},from:()=>{throw Error('unexpected table')}}}`;
let browser;
try{
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--host-resolver-rules=MAP master.test 127.0.0.1']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:900}});
  await page.route('**/*',route=>{const u=route.request().url();if(u.includes('cdn.jsdelivr.net/npm/@supabase/supabase-js'))return route.fulfill({status:200,contentType:'text/javascript',body:sdk});if(u.startsWith(origin+'/'))return route.continue();return route.abort();});
  await page.goto(origin+'/alta/',{waitUntil:'networkidle'});
  await page.getByRole('heading',{name:'Panel maestro'}).waitFor();
  assert.equal(await page.locator('.md-kpi').count(),4);
  assert.equal(await page.locator('.md-kpi.hero strong').innerText(),'3');
  assert.equal(await page.locator('.md-queue-summary strong').first().innerText(),'1');
  const layout=await page.evaluate(()=>({w:document.documentElement.clientWidth,sw:document.documentElement.scrollWidth,columns:getComputedStyle(document.querySelector('.md-kpis')).gridTemplateColumns.split(' ').length}));
  assert.equal(layout.sw,layout.w);assert.equal(layout.columns,width===390?2:4);
  await page.getByTestId('master-work-queue').locator('[data-master-focus]').click();
  assert.equal(await page.getByTestId('business-card').count(),1);
  assert.match(await page.getByTestId('business-card').innerText(),/Barbería Atlas/);
  await page.locator('[data-master-clear-filters]').click();assert.equal(await page.getByTestId('business-card').count(),3);
  await page.locator('#master-search').fill('luma');assert.equal(await page.getByTestId('business-card').count(),1);
  await page.locator('#master-filter-plan').selectOption('pro');assert.equal(await page.getByTestId('business-card').count(),0);
  await page.locator('[data-master-clear-filters]').click();await page.locator('#master-filter-status').selectOption('test');assert.equal(await page.getByTestId('business-card').count(),1);
  await page.getByRole('button',{name:'Inicio',exact:true}).click();
  await page.locator('[data-master-filter-plan="barberia"]').click();assert.equal(await page.getByTestId('business-card').count(),1);
  await page.getByRole('button',{name:'Inicio',exact:true}).click();await page.locator('[data-master-tab=sistema]').click();await page.getByText('Conexión confirmada').waitFor();
  await page.getByRole('button',{name:'Ajustes',exact:true}).click();await page.getByText('No hay acciones registradas todavía.').waitFor();await page.locator('[name=goal]').fill('12');await page.getByRole('button',{name:'Guardar meta'}).click();await page.getByText('Meta guardada.',{exact:true}).waitFor();await page.getByRole('button',{name:'Inicio',exact:true}).click();await page.getByTestId('master-goal').getByText('2 / 12').waitFor();assert.equal(await page.getByTestId('master-renewals').locator('[data-master-focus]').count(),1);
  await page.getByRole('button',{name:'Mensajes',exact:true}).click();await page.getByText('Aún no has enviado comunicados.').waitFor();await page.locator('[name=audience]').selectOption('business');assert.ok(await page.locator('[data-message-business]').isVisible());await page.locator('[name=business_search]').fill('barberia');assert.equal(await page.locator('[name=business] option').count(),2);assert.match(await page.locator('[name=business] option').nth(1).innerText(),/Barbería Atlas/);
  await page.getByRole('button',{name:'Ingresos',exact:true}).click();await page.getByText('Sin pagos registrados.').waitFor();
  await page.getByRole('button',{name:'Alertas',exact:true}).click();await page.getByTestId('master-work-queue').waitFor();
  await page.getByRole('button',{name:'Inicio',exact:true}).click();await page.evaluate(()=>window.__queueFail=true);
  await page.getByRole('button',{name:'Actualizar dashboard'}).click();await page.getByText('No se pudo consultar el seguimiento. Pulsa actualizar.').waitFor();assert.equal(await page.locator('.md-kpi.hero strong').innerText(),'—');
  await page.getByTestId('new-business').click();await page.getByTestId('client-email').waitFor();assert.equal(await page.locator('body.master-dashboard').count(),0);
  await page.close();
 }
 console.log('PASS master dashboard: both widths, real UI, plan/status/search, follow-up shortcut, refresh failure and preserved onboarding');
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
