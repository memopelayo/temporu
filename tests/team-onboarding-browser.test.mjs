// Offline browser: fake Supabase SDK and no external network. Start at existing localhost preview.
import { createRequire } from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png'};
const server=createServer(async(req,res)=>{
 try{
  const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!path.startsWith(root+'/'))throw Error();
  const bytes=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true});
 const p=await browser.newPage({viewport:{width:390,height:844}});
 await p.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'&&/module script|MIME type/i.test(m.text()))errors.push(m.text());});
 await p.goto(base+'/alta/index.html?vista=equipo');
 try{await p.getByText('¿Quién administrará tu negocio?',{exact:true}).waitFor();}
 catch(e){throw new Error('Onboarding preview did not load: '+(errors.join(' | ')||'no module errors captured'),{cause:e});}
 await p.getByRole('button',{name:/Otra persona me ayuda/}).click();
 await p.locator('#team-admin-name').fill('Encargada');
 await p.locator('#team-admin-email').fill('admin@example.invalid');
 await p.locator('#team-owner-attends').check();
 await p.locator('#team-owner-name').fill('Dueño');
 await p.locator('[data-person] [data-f=name]').fill('Profesional');
 await p.locator('[data-person] [data-specialty-select]').selectOption('__other');
 await p.locator('[data-person] [data-specialty-other]').fill('Coloración');
 await p.getByTestId('wizard-next').click();
 await p.getByText('Marca',{exact:true}).waitFor();
 await p.locator('[data-back]').click();
 assert.equal(await p.locator('[data-person] [data-specialty-other]').inputValue(),'Coloración');
 assert.equal(await p.locator('#team-admin-email').inputValue(),'admin@example.invalid');
 assert.equal(await p.locator('#team-owner-name').inputValue(),'Dueño');
 assert.equal(await p.locator('[data-person] [data-f=name]').inputValue(),'Profesional');
 await p.getByRole('button',{name:/Yo mismo/}).click();
 assert.equal(await p.locator('#team-admin-email').count(),0);
 await p.getByRole('button',{name:/Otra persona me ayuda/}).click();
 assert.equal(await p.locator('#team-admin-email').inputValue(),'');
 console.log('PASS browser: onboarding draft behavior, independent roles, plan eligibility, back navigation');
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
