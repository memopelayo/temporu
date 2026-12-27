// Automated test of the deployed QA app, not an example/mock. Synthetic identities only.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
function totp(secret){let acc=0,bits=0;const bytes=[];for(const ch of secret.toUpperCase().replace(/=+$/,'')){const n='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(ch);assert.ok(n>=0);acc=(acc<<5)|n;bits+=5;if(bits>=8){bits-=8;bytes.push((acc>>bits)&255)}}const msg=Buffer.alloc(8);msg.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const mac=createHmac('sha1',Buffer.from(bytes)).update(msg).digest();return String((mac.readUInt32BE(mac[mac.length-1]&15)&0x7fffffff)%1000000).padStart(6,'0')}

const origin='https://temporu-pro-test.memopelayo.workers.dev';
const qa='https://rtvtfhdwfemyjfqjpnrm.supabase.co';
const accounts=JSON.parse(await readFile(process.env.PRO_QA_ACCOUNTS,'utf8'));
const brand='a54df866-2056-4840-9f57-dc39bff3ed55',local='91f15608-4f76-459c-9f3a-f44fe182338d';
for(const r of ['owner','manager','local','outsider']) assert.equal(accounts[r].email,'qa-pro-ui-'+r+'-20261227@example.invalid');
const config=await fetch(origin+'/app/js/data/config.js');assert.equal(config.status,200);const text=await config.text();assert.ok(text.includes(qa)&&!text.includes('akykvhposjgtfuferewp'));
const apiKey=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1)).anonKey;
const browser=await chromium.launch({headless:true});let passed=0,failed=0;
const check=(v,label)=>{assert.ok(v,label);passed++;console.log('PASS '+label)};
const app=origin+'/app/?pro='+brand;
async function csv(page){const ready=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar reporte CSV'}).click();const d=await ready;const chunks=[];for await(const c of await d.createReadStream())chunks.push(c);return Buffer.concat(chunks).toString('utf8')}
async function label(page,role){await page.getByRole('heading',{name:role,exact:true}).waitFor({timeout:30000});}
async function report(page){await page.locator('.pro-kpis').waitFor({timeout:25000});}
async function caseFor(role,body){
 const context=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true,timezoneId:'America/Mexico_City'});
 let token;const page=await context.newPage();
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname==='akykvhposjgtfuferewp.supabase.co'||u.hostname==='temporu.com'||u.hostname==='www.temporu.com')return route.abort();return route.continue()});
 page.on('response',async res=>{if(res.url().startsWith(qa+'/auth/v1/token?grant_type=password')&&res.ok()){try{token=(await res.json()).access_token}catch{}}});
 try{
 await page.goto(app,{waitUntil:'domcontentloaded',timeout:30000});
 await page.getByTestId('auth-email').fill(accounts[role].email);
 await page.getByTestId('auth-pass').fill(accounts[role].password);
 await page.getByTestId('auth-submit').click();
 await body(page);check(Boolean(token),role+' real password auth');
 }catch(e){failed++;console.log('FAIL '+role+' '+(e instanceof assert.AssertionError?e.message.split('\n')[0]:'UI selector or HTTP timeout'));const body=await page.locator('#app h1').first().textContent({timeout:1000}).catch(()=>null);if(body)console.log('Observed heading: '+body.slice(0,80))}
 finally{
 if(token){const r=await context.request.post(qa+'/auth/v1/logout?scope=local',{headers:{apikey:apiKey,Authorization:'Bearer '+token}});if(![200,204,401,403].includes(r.status())){failed++;console.log('FAIL '+role+' logout HTTP '+r.status())}}
 await context.close();
 }
}
try{
 await caseFor('owner',async page=>{
 await label(page,'Resumen global');await report(page);
 check(await page.locator('.pro-kpi--value').getByText('$700',{exact:true}).count()===1,'owner consolidated 700 MXN');
 check(await page.locator('.pro-locations-grid h3').count()===2,'owner sees both branches');
 await page.getByLabel('Sucursal').selectOption(local);
 await page.locator('.pro-kpi--value').getByText('$400',{exact:true}).waitFor();
 check(await page.locator('.pro-locations-grid h3').count()===1,'owner filters to Centro');
 const contents=await csv(page);check(contents.includes('Valor MXN')&&contents.includes('400')&&!contents.includes('QA Flujo Principal'),'owner filtered financial CSV');
 await page.getByRole('button',{name:'Gestionar accesos'}).click();
 const card=page.locator('.pro-access .pro-card').filter({hasText:accounts.manager.email});
 await card.getByRole('button',{name:'Editar'}).waitFor({timeout:20000});
 check(await card.isVisible(),'owner access management loads real manager');
 await card.getByRole('button',{name:'Editar'}).click();
 await page.getByLabel('Importes financieros',{exact:true}).check();
 await page.getByRole('button',{name:'Guardar permisos'}).click();
 await page.getByRole('heading',{name:'Verificación de identidad'}).waitFor();
 check(await page.getByRole('button',{name:'Configurar autenticador'}).isVisible(),'owner real additional verification prompt');
 await page.getByRole('button',{name:'Configurar autenticador'}).click();
 const key=await page.getByLabel('Clave manual del autenticador').inputValue({timeout:20000});
 const code=totp(key);await page.getByLabel('Código de seis dígitos').fill(code);
 await page.getByRole('button',{name:'Verificar y continuar'}).click();
 await page.getByText('Permisos actualizados.',{exact:true}).waitFor({timeout:25000});
 check(await card.getByText('Importes financieros',{exact:false}).isVisible(),'owner TOTP grant persisted in real UI');
 await caseFor('manager',async mgr=>{
 await label(mgr,'Gerencia general');await report(mgr);
 await mgr.getByRole('button',{name:'Ejecutiva',exact:true}).click();await report(mgr);
 await mgr.locator('.pro-kpi--value').getByText('$700',{exact:true}).waitFor();
 check(true,'manager sees finance only after UI TOTP grant');
 });
 await card.getByRole('button',{name:'Editar'}).click();
 await page.getByLabel('Importes financieros',{exact:true}).uncheck();
 await page.getByRole('button',{name:'Guardar permisos'}).click();
 await page.getByText('Permisos actualizados.',{exact:true}).waitFor({timeout:25000});
 check(await card.getByText('Importes financieros',{exact:false}).count()===0,'owner removes finance in UI');

 await page.setViewportSize({width:390,height:844});
 check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'owner mobile width');
 });
 await caseFor('manager',async page=>{
 await label(page,'Gerencia general');await report(page);
 check(await page.locator('.pro-locations-grid h3').count()===2,'manager sees both branches');
 check(await page.getByRole('button',{name:'Abrir QA Flujo Centro'}).isVisible(),'manager can open branch');
 await page.getByRole('button',{name:'Ejecutiva',exact:true}).click();await report(page);
 check(await page.getByText('Valor de citas confirmadas',{exact:true}).count()===0,'manager finance hidden');
 check(await page.getByRole('button',{name:'Descargar reporte CSV'}).count()===0,'manager export blocked');
 check(await page.getByRole('button',{name:'Gestionar accesos'}).count()===0,'manager cannot manage permissions');
 await page.setViewportSize({width:390,height:844});
 check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'manager mobile width');
 await page.getByRole('button',{name:'Abrir QA Flujo Centro'}).click();
 await page.getByText('QA Flujo Cliente 2',{exact:false}).first().waitFor({timeout:25000});
 check(await page.getByText('QA Flujo Cliente 1',{exact:false}).count()===0,'manager Centro agenda scoped');
 });
 await caseFor('local',async page=>{
 await label(page,'Tu sucursal');await report(page);
 check(await page.locator('.pro-locations-grid h3').count()===1,'local sees one branch');
 check(await page.getByRole('button',{name:'Abrir QA Flujo Principal'}).count()===0,'local cannot open principal');
 await page.getByRole('button',{name:'Ejecutiva',exact:true}).click();await report(page);
 check(await page.getByText('Valor de citas confirmadas',{exact:true}).count()===0,'local finance hidden');
 const contents=await csv(page);check(!contents.includes('Valor MXN')&&!contents.includes('QA Flujo Principal'),'local CSV scoped without amounts');
 await page.setViewportSize({width:390,height:844});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'local mobile width');
 await page.getByRole('button',{name:'Abrir QA Flujo Centro'}).click();
 await page.getByText('QA Flujo Cliente 2',{exact:false}).first().waitFor({timeout:25000});
 check(await page.getByText('QA Flujo Cliente 1',{exact:false}).count()===0,'local agenda scoped to Centro');
 });
 await caseFor('outsider',async page=>{
 await page.getByText('No tienes acceso a esta marca.',{exact:true}).waitFor({timeout:25000});
 check(await page.locator('.pro-kpis').count()===0,'outsider denied');
 });
 console.log('LIVE QA UI: '+passed+' passed; '+failed+' failed');
 if(failed)process.exitCode=1;
}finally{await browser.close()}
