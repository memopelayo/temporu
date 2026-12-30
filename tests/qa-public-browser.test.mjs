// Browser integration with real frontend, synthetic responses only; no external services.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {resolve,extname,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const host='https://temporu-booking-router-test.memopelayo.workers.dev';
const qa='https://rtvtfhdwfemyjfqjpnrm.supabase.co';
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
const id=n=>'50000000-0000-4000-8000-'+String(n).padStart(12,'0');
const fakeSdk=`
export function createClient(url) {
 if(url!==${JSON.stringify(qa)})throw Error('wrong project');
 const bid='${id(1)}', st='${id(2)}', svc='${id(3)}';
 const giro=sessionStorage.getItem('qaGiro');
 const pro=sessionStorage.getItem('qaPro')==='1';
 const load=()=>JSON.parse(sessionStorage.getItem('qaAppt')||'null');
 const calls=()=>JSON.parse(sessionStorage.getItem('qaCalls')||'[]');
 const state=()=>({business:{id:bid,slug:pro?'salon-qa-centro':'salon-qa',name:pro?'Sucursal Centro':'Negocio ficticio',giroId:giro,plan:pro?'pro':'barberia',planStatus:'activo',cancelHours:2,hours:Array.from({length:7},(_,dow)=>({dow,closed:false,open:'09:00',close:'18:00'}))},staff:[{id:st,name:'Profesional',active:true},{id:'${id(4)}',name:'Segunda persona',active:true}],services:[{id:svc,name:'Servicio ficticio',price:250,durationMin:30,active:true}],appointments:load()?[load()]:[],clients:[],blocks:[]});
 return {rpc:async(name,args)=>{
   sessionStorage.setItem('qaCalls',JSON.stringify([...calls(),name]));
   if(name==='pro_public_locations')return {data:pro&&args.p_slug==='salon-qa'?[{name:'Principal',slug:'salon-qa',local_slug:'principal',address:'Calle principal'},{name:'Centro',slug:'salon-qa-centro',local_slug:'centro',address:'Calle centro'}]:[]};
   if(name==='public_business'){if(args.p_slug!==(pro?'salon-qa-centro':'salon-qa'))throw Error('wrong slug');return {data:state()};}
   if(name==='public_book_attributed'||name==='public_book'){
     await new Promise(r=>setTimeout(r,250));
     if(load())throw Error('duplicate request');
     const a={id:'${id(5)}',code:'0123456789ABCDEF0123456789ABCDEF',referenceCode:'K7QP2M',clientName:args.p_name,staffId:st,staffName:'Profesional',serviceId:svc,serviceName:'Servicio ficticio',date:args.p_date,start:args.p_start,end:args.p_start==='10:00'?'10:30':'11:30',durationMin:30,price:250,status:'confirmada'};
     sessionStorage.setItem('qaAppt',JSON.stringify(a));return {data:a};
   }
   if(name==='public_appointment')return {data:{state:state(),appt:load()}};
   if(name==='public_reschedule'){
     const a={...load(),date:args.p_date,start:args.p_start,end:'11:30'};sessionStorage.setItem('qaAppt',JSON.stringify(a));return {data:a};
   }
   if(name==='public_cancel'){const a={...load(),status:'cancelada'};sessionStorage.setItem('qaAppt',JSON.stringify(a));return {data:a};}
   throw Error('unexpected '+name);
 },functions:{invoke:async(name)=>{if(name!=='cita-confirmacion')throw Error('unexpected function');return {data:{sent:false,reason:'not_configured'}}}}};
}
`;
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true});
try {
 for(const scenario of ['barberia','salon','unas','pro']){
  const giro=scenario==='pro'?'salon':scenario;
  const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Mexico_City'});
  await page.addInitScript(({g,pro})=>{sessionStorage.setItem('qaGiro',g);sessionStorage.setItem('qaPro',pro?'1':'0');},{g:giro,pro:scenario==='pro'});
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.href.startsWith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm'))return route.fulfill({contentType:'text/javascript',body:fakeSdk});
   if(u.origin===qa&&u.pathname==='/functions/v1/business-media-public'){
    const headers={'access-control-allow-origin':'*'};
    if(u.searchParams.has('kind'))return route.fulfill({contentType:'image/png',headers,body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAF0AAAAASUVORK5CYII=','base64')});
    return route.fulfill({contentType:'application/json',headers,body:JSON.stringify({logo:{version:id(6)},local:{version:id(7)}})});
   }
   if(u.origin!==host)return route.abort();
   try{
    const path=u.pathname.startsWith('/negocios/')?'/reservar.html':u.pathname;
    const file=resolve(root,'.'+path);if(!file.startsWith(root+'/'))throw Error();
    let body=await readFile(file);
    if(path==='/app/js/data/config.js')body='export const supabaseConfig={url:'+JSON.stringify(qa)+',anonKey:"sb_publishable_synthetic_no_network",businessMediaEnabled:true};';
    if(path==='/app/js/paths.js')body=body.toString().replaceAll('https://temporu.com',host);
    return route.fulfill({contentType:mime[extname(file)]||'application/octet-stream',body});
   }catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto(host+(giro==='barberia'?'/reservar.html?n=salon-qa':'/negocios/salon-qa'),{referer:'https://www.instagram.com/'});
  if(scenario==='pro'){
   await page.getByRole('heading',{name:'Elige tu sucursal'}).waitFor();
   await page.getByRole('link',{name:'Reservar'}).nth(1).click();
   await page.waitForURL('**/negocios/salon-qa/centro');
   await page.getByText('Sucursal Centro',{exact:true}).first().waitFor();
   await page.getByTestId('change-branch').click();
   await page.getByRole('heading',{name:'Elige tu sucursal'}).waitFor();
   await page.getByRole('link',{name:'Reservar'}).nth(1).click();
   await page.waitForURL('**/negocios/salon-qa/centro');
  }
  await page.getByTestId('book-cover').waitFor();
  await page.getByAltText('Foto del local').waitFor();
  await page.getByTestId('book-start').click();
  await page.getByTestId('service').waitFor();
  await page.getByTestId('wizard-next').click();
  await page.locator('[data-slot="10:00"]').click();
  await page.getByTestId('wizard-next').click();
  await page.getByTestId('client-name').fill('Cliente ficticio');
  await page.getByTestId('client-phone').fill('0000000000');
  await page.getByTestId('client-email').fill('fixture@example.invalid');
  await page.getByTestId('confirm-booking').evaluate(button=>{button.click();button.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
  await page.getByTestId('booking-code').waitFor();
  assert.equal(await page.getByTestId('booking-code').innerText(),'K7QP2M');
  assert.match(await page.getByTestId('email-note').innerText(),/desactivado|No se pudo enviar/);
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('qaCalls')).filter(x=>x==='public_book'||x==='public_book_attributed').length),1);
  const link=await page.getByTestId('manage-link').innerText();
  assert.equal(link,host+'/cita.html?codigo=0123456789ABCDEF0123456789ABCDEF');
  const previousLookups=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('qaCalls')).filter(x=>x==='public_appointment').length);
  await page.goto(host+'/cita.html?codigo=K7QP2M');
  await page.getByText('Esta referencia no permite abrir la cita.',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('qaCalls')).filter(x=>x==='public_appointment').length),previousLookups);
  await page.goto(link);
  await page.getByTestId('manage-change').click();
  await page.locator('[data-slot="11:00"]').click();
  await page.getByTestId('save-change').click();
  await page.locator('[data-testid="detail-end"][data-start="11:00"]').waitFor();
  await page.getByTestId('manage-cancel').click();
  await page.getByTestId('confirm-cancel').click();
  await page.getByRole('heading',{name:'Cita cancelada'}).waitFor();
  // Actual browser image encoding: synthetic canvas, never an uploaded user image.
  const sizes=await page.evaluate(async()=>{
   const {prepareLogo,prepareLocalPhoto}=await import('/app/js/team/brand-media.js');
   const c=document.createElement('canvas');c.width=1800;c.height=1200;
   const ctx=c.getContext('2d');ctx.fillStyle='#ebdbcc';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#3b2520';ctx.fillRect(10,15,400,300);
   const blob=await new Promise(r=>c.toBlob(r,'image/png'));
   const logo=await prepareLogo(blob),photo=await prepareLocalPhoto(blob);
   const l=await createImageBitmap(logo),p=await createImageBitmap(photo);
   return {logo:logo.size,photo:photo.size,lw:l.width,pw:p.width};
  });
  assert(sizes.logo<=128000&&sizes.photo<=300000&&sizes.lw<=384&&sizes.pw<=1200);
  console.log('PASS mobile mock: '+scenario+' booking, double tap, email disabled notice, modify/cancel, image compression');
  await page.close();
 }
}finally{await browser.close();}
