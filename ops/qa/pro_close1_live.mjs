import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const origin='https://temporu-pro-test.memopelayo.workers.dev',qa='https://rtvtfhdwfemyjfqjpnrm.supabase.co';
const brand='d299f6cd-1bed-4bd5-9f1e-11ae112a401d',slug='qa-pro-close1-20261227',child=slug+'-centro';
const account=JSON.parse(await readFile(process.env.PRO_QA_ACCOUNT,'utf8'));
assert.equal(account.email,'qa-pro-close1-owner-20261227@example.invalid');
const config=await fetch(origin+'/app/js/data/config.js');assert.equal(config.status,200);const cfg=await config.text();assert.ok(cfg.includes(qa)&&!cfg.includes('akykvhposjgtfuferewp'));const api=JSON.parse(cfg.slice(cfg.indexOf('{'),cfg.lastIndexOf('}')+1)).anonKey;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});let passed=0,failed=0,token,privateCode,bookingCalls=0,simulated=false,blocked=false;
const check=(v,label)=>{assert.ok(v,label);passed++;console.log('PASS '+label)};
const contexts=[];
async function newContext(viewport={width:390,height:844}){
 const ctx=await browser.newContext({viewport,timezoneId:'America/Mexico_City'});contexts.push(ctx);
 await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.hostname==='akykvhposjgtfuferewp.supabase.co'||u.hostname==='temporu.com'||u.hostname==='www.temporu.com'||u.hostname==='wa.me'||u.hostname.endsWith('.whatsapp.com')){blocked=true;return route.abort()}
 if(u.origin===qa&&u.pathname.startsWith('/functions/v1/')&&u.pathname!=='/functions/v1/business-media-public')return route.abort();
 if(u.origin===qa&&req.method()==='POST'&&u.pathname.startsWith('/rest/v1/rpc/')){
 const name=u.pathname.split('/').at(-1);let args={};try{args=req.postDataJSON()||{}}catch{}
 if(name==='public_book'||name==='public_book_attributed'){if(args.p_slug!==child||args.p_name!=='QA Cierre Cliente' || args.p_whatsapp!=='0000000000'||args.p_email){blocked=true;return route.abort()}bookingCalls++}
 if(['public_reschedule','public_cancel'].includes(name)&&(!privateCode||args.p_code!==privateCode)){blocked=true;return route.abort()}
 if(name==='pro_dashboard'&&simulated){simulated=false;return route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify({message:'QA fallo de conexión simulado'})})}
 }
 return route.continue();
 });
 return ctx;
}
async function owner(){
 const ctx=await newContext({width:1280,height:900});const page=await ctx.newPage();
 page.on('response',async r=>{if(r.url().startsWith(qa+'/auth/v1/token?grant_type=password')&&r.ok()){try{token=(await r.json()).access_token}catch{}}});
 try{
 await page.goto(origin+'/app/?pro='+brand,{waitUntil:'domcontentloaded'});
 await page.getByTestId('auth-email').fill(account.email);await page.getByTestId('auth-pass').fill(account.password);await page.getByTestId('auth-submit').click();
 await page.getByRole('heading',{name:'Resumen global',exact:true}).waitFor({timeout:30000});await page.locator('.pro-kpis').waitFor({timeout:25000});
 check(await page.locator('.pro-kpi--value').getByText('$0',{exact:true}).count()===1,'empty dashboard displays zero revenue');
 check(await page.getByText('No hay citas confirmadas en el periodo.',{exact:true}).isVisible(),'empty trend has meaningful message');
 check(await page.locator('.pro-locations-grid h3').count()===2,'empty brand retains both branches');
 await page.getByLabel('Periodo').selectOption('custom');await page.getByLabel('Desde',{exact:true}).fill('2026-12-31');await page.getByLabel('Hasta',{exact:true}).fill('2026-12-01');await page.getByRole('button',{name:'Aplicar',exact:true}).click();
 check(await page.getByText('Elige un periodo válido de hasta 366 días.',{exact:true}).isVisible(),'invalid date range rejected in UI');
 check(await page.getByRole('button',{name:'Descargar reporte CSV'}).count()===0,'invalid report hides CSV');
 simulated=true;await page.getByLabel('Periodo').selectOption('month');
 await page.getByRole('button',{name:'Reintentar',exact:true}).waitFor({timeout:25000});const displayed=(await page.locator('.pro-report-status').innerText()).trim();
 check(!simulated&&displayed.length>0&&await page.locator('.pro-kpis').count()===0,'simulated request failure shows status and removes stale report');
 console.log('Observed error status: '+displayed.slice(0,100));
 await page.getByRole('button',{name:'Reintentar',exact:true}).click();await page.locator('.pro-kpis').waitFor();
 check(await page.locator('.pro-kpi--value').getByText('$0',{exact:true}).count()===1,'retry restores real empty report');
 check(await page.getByRole('button',{name:'Reintentar',exact:true}).isVisible()===false,'retry control removed after recovery');
 }finally{
 if(token){const r=await ctx.request.post(qa+'/auth/v1/logout?scope=local',{headers:{apikey:api,Authorization:'Bearer '+token}});check([200,204].includes(r.status()),'owner session logged out')}
 await ctx.close();
 }
}
async function choose(page){
 await page.goto(origin+'/negocios/'+slug,{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Elige tu sucursal'}).waitFor({timeout:25000});
 const centro=page.locator('.hcard').filter({hasText:'QA Cierre Centro'});await centro.getByRole('link',{name:'Reservar',exact:true}).click();
 await page.waitForURL(origin+'/negocios/'+slug+'/centro');await page.getByTestId('book-cover').waitFor({timeout:25000});
 await page.getByTestId('book-start').click();await page.getByTestId('service').filter({hasText:'QA Corte Cierre'}).click();await page.getByTestId('wizard-next').click();
 await page.getByTestId('staff').filter({hasText:'QA Profesional A'}).click();
}
async function customer(){
 const ctx=await newContext();const page=await ctx.newPage();
 await page.goto(origin+'/negocios/'+slug+'/inexistente');await page.getByRole('heading',{name:'No encontramos esa página'}).waitFor({timeout:25000});check(true,'unknown branch handled without exposing other business');
 await choose(page);check(page.url()===origin+'/negocios/'+slug+'/centro','public chooser navigates to selected branch');
 check(await page.getByTestId('staff').filter({hasText:'QA Profesional A'}).count()===1&&await page.getByTestId('staff').filter({hasText:'QA Profesional B'}).count()===1,'two selectable professionals in real branch');
 await page.locator('[data-testid="pick-date"].off').first().click();
 check(await page.getByTestId('no-slots').isVisible(),'closed day displays no slots');
 check(await page.getByTestId('wizard-next').isDisabled(),'closed day cannot continue');
 const dates=await page.getByTestId('pick-date').evaluateAll(els=>els.map((e,i)=>({i,date:e.getAttribute('data-date'),closed:e.classList.contains('off')})));
 const open=dates.find(d=>d.i>=2&&!d.closed);assert.ok(open,'future open date');
 await page.locator('[data-date="'+open.date+'"]').click();await page.locator('[data-slot="10:00"]').click();await page.getByTestId('wizard-next').click();
 await page.getByTestId('client-name').fill('QA Cierre Cliente');await page.getByTestId('client-phone').fill('123');
 await page.getByTestId('confirm-booking').click();check(await page.getByText('Faltan números: el WhatsApp lleva 10 dígitos.',{exact:true}).isVisible(),'invalid phone rejected');check(bookingCalls===0,'invalid data sends no booking');
 await page.getByTestId('client-phone').fill('0000000000');await page.getByTestId('confirm-booking').evaluate(b=>{b.click();b.dispatchEvent(new MouseEvent('click',{bubbles:true}))});
 await page.getByRole('heading',{name:'Cita confirmada'}).waitFor({timeout:30000});
 const ref=(await page.getByTestId('booking-code').innerText()).trim(),link=(await page.getByTestId('manage-link').innerText()).trim(),u=new URL(link);
 check(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(ref),'confirmed booking has valid six-character reference');
 privateCode=u.searchParams.get('codigo');check(u.origin===origin&&u.pathname==='/cita.html'&&/^[A-F0-9]{32}$/.test(privateCode)&&privateCode!==ref,'private link is separate and QA-only');
 check(bookingCalls===1,'double click produces one real booking request');
 await page.goto(origin+'/cita.html?codigo='+ref);await page.getByText('Esta referencia no permite abrir la cita.',{exact:false}).waitFor();check(true,'public reference does not open private appointment');
 await page.goto(link);await page.getByTestId('manage-change').click();await page.locator('[data-slot="11:00"]').click();await page.getByTestId('save-change').click();
 await page.locator('[data-testid="detail-end"][data-start="11:00"]').waitFor({timeout:25000});check(true,'customer reschedules real appointment');
 const other=await ctx.newPage();await choose(other);await other.locator('[data-date="'+open.date+'"]').click();await other.locator('[data-slot="11:00"]').waitFor();
 check(await other.locator('[data-slot="11:00"]').isDisabled(),'second browser cannot select reserved time');await other.close();
 await page.getByTestId('manage-cancel').click();await page.getByTestId('confirm-cancel').click();await page.getByRole('heading',{name:'Cita cancelada'}).waitFor({timeout:25000});check(true,'customer cancels real booking');
 const again=await ctx.newPage();await choose(again);await again.locator('[data-date="'+open.date+'"]').click();await again.locator('[data-slot="11:00"]').waitFor();check(await again.locator('[data-slot="11:00"]').isEnabled(),'cancelled slot available again');
 check(await again.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'public wizard fits mobile');
 await ctx.close();
}
try{
 try{await owner()}catch(e){failed++;console.log('FAIL owner '+(e instanceof assert.AssertionError?e.message.split('\n')[0]:'UI selector / HTTP timeout'))}
 if(process.env.PRO_QA_RETRY_ONLY!=='1'){try{await customer()}catch(e){failed++;console.log('FAIL customer '+(e instanceof assert.AssertionError?e.message.split('\n')[0]:'UI selector / HTTP timeout'))}} else {check(bookingCalls===0,'owner-only retry creates no second booking')}
 check(!blocked,'no production or external messaging route attempted');
 console.log('BLOCK1 LIVE: '+passed+' passed; '+failed+' failed');
 if(failed)process.exitCode=1;
}finally{await browser.close()}
