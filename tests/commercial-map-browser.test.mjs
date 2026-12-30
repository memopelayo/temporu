import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const pageHtml=`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><link rel=stylesheet href="/app/commercial-map.css"><div id="root"></div><script type=module>
import {mountCommercialMap} from '/app/js/commercial-map.js';
const p={id:'place1',displayName:'Estudio Nuevo',formattedAddress:'Puebla',location:{toJSON:()=>({lat:19.04,lng:-98.2})}};
class GMap {constructor(){this.zoom=12;} addListener(){return {remove(){}};} getZoom(){return this.zoom;} getCenter(){return {toJSON:()=>({lat:19.04,lng:-98.2})}} getBounds(){return {getNorthEast:()=>({toJSON:()=>({lat:19.05,lng:-98.19})})}} panTo(){} setZoom(z){this.zoom=z;}}
class Marker{constructor(o){Object.assign(this,o);window.markers=(window.markers||0)+1;}}
class Rectangle{constructor(){window.heat=(window.heat||0)+1;}setMap(){}}
class Place{static async searchNearby(){window.searches=(window.searches||0)+1;return {places:[p]};}}
window.google={maps:{Rectangle,importLibrary:async()=>({Map:GMap,AdvancedMarkerElement:Marker,Place})}};
const rows=[{id:'1',name:'Uñas Propias',giroId:'unas',plan:'solo',planStatus:'activo'},{id:'2',name:'Prueba',giroId:'unas',plan:'solo',planStatus:'activo'}];
mountCommercialMap(document.getElementById('root'),{businesses:rows,overview:[{id:'1',test:false},{id:'2',test:true}],data:{masterCommercialMap:async()=>({locations:[{id:'1',lat:19.04,lng:-98.20},{id:'2',lat:19.04,lng:-98.20}],prospects:[]}),masterCommercialProspect:async(id,stage,note)=>({place_id:id,stage,note})}});
</script>`;
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname;if(path==='/'){res.setHeader('Content-Type','text/html');return res.end(pageHtml);}if(!path.startsWith('/app/')){res.statusCode=404;return res.end();}res.setHeader('Content-Type',path.endsWith('.css')?'text/css':'text/javascript');res.end(await readFile('.'+path));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:390,height:844}});await page.goto('http://127.0.0.1:'+server.address().port);await page.getByText('Uñas Propias',{exact:true}).waitFor();assert.equal(await page.locator('[data-cm-card]').count(),1);await page.locator('[name=key]').fill('AIza'+ 'x'.repeat(30));await page.getByRole('button',{name:'Activar mapa'}).click();await page.getByText('Mapa listo.',{exact:false}).waitFor();assert.equal(await page.evaluate(()=>window.searches||0),0);await page.locator('[data-cm-giro]').selectOption('unas');await page.getByRole('button',{name:'Buscar prospectos en esta zona'}).click();await page.getByText('Estudio Nuevo',{exact:true}).waitFor();await page.locator('[name=stage]').selectOption('interested');await page.locator('[name=note]').fill('Visita pendiente');await page.getByRole('button',{name:'Guardar seguimiento'}).click();await page.getByText('Seguimiento guardado.',{exact:true}).waitFor();await page.getByRole('button',{name:'Mapa de calor',exact:true}).click();assert.ok(await page.evaluate(()=>window.heat>0));assert.equal(await page.locator('[data-cm-card]').count(),1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);console.log('PASS commercial map UI: filters, mock provider, prospect, heat, mobile width');}finally{await browser?.close();await new Promise(r=>server.close(r));}
