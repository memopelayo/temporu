import {supabaseConfig} from './data/config.js';
const $=id=>document.getElementById(id);
const kinds={javascript:'Error de JavaScript',promise:'Operación inesperada',asset:'Recurso no cargado',startup_timeout:'Pantalla sin cargar',network:'Fallo de conexión',server:'Error del servidor',slow_request:'Consulta lenta',manual:'Reporte de usuario'};
const modules={bootstrap:'Inicio',agenda:'Agenda',absence:'Ausencias',booking:'Reservación',auth:'Acceso',team:'Team',pro:'Pro',api:'API'};
const pages={agenda:'Agenda',booking:'Reserva pública',booking_manage:'Gestión de cita',signup:'Alta'};
const reasons={loading:'Pantalla que no carga',booking:'Problema con una cita',absence:'Gestión de ausencias',notification:'Notificaciones o correo',account:'Acceso a cuenta',other:'Otro problema'};
let client, busy=false;
function td(tr,value){const el=document.createElement('td');el.textContent=value;tr.append(el);return el;}
function deny(text){$('status').textContent=text;$('stats').hidden=true;$('items').hidden=true;$('reports').hidden=true;$('refresh').hidden=true;const a=document.createElement('a');a.className='button';a.href='../index.html';a.textContent='Ir al acceso de Temporu';$('status').after(a);}
async function load(){
 if(busy)return;busy=true;$('refresh').disabled=true;
 try{
 const [{data,error},manual]=await Promise.all([client.rpc('monitor_summary'),client.rpc('monitor_manual_reports')]);
 if(error)throw error;
 $('stats').hidden=false;$('items').hidden=false;$('refresh').hidden=false;
 $('status').textContent=data.items.length?'':'Todavía no hay incidencias registradas.';
 $('pending').textContent=String(data.pending);
 const frag=document.createDocumentFragment();
 for(const r of data.items){
  const tr=document.createElement('tr');td(tr,kinds[r.kind]||'Incidencia');td(tr,(modules[r.module]||'API')+' · '+(pages[r.page]||'Temporu'));td(tr,r.browser);td(tr,String(r.occurrences));td(tr,new Date(r.last_seen).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}));
  const cell=td(tr,'');const mark=document.createElement('button');mark.type='button';mark.className='secondary';mark.textContent=r.resolved_at?'Atendida':'Marcar atendida';mark.disabled=!!r.resolved_at;
  mark.onclick=async()=>{mark.disabled=true;try{const {error}=await client.rpc('monitor_resolve',{p_id:r.id});if(error)throw error;await load();}catch(_){mark.disabled=false;$('status').textContent='No se pudo actualizar. Intenta de nuevo.';}};cell.append(mark);frag.append(tr);
 }
 $('rows').replaceChildren(frag);
 $('reports').hidden=false;
 if(manual.error){$('report-status').textContent='No se pudieron consultar los reportes manuales.';$('report-rows').replaceChildren();}
 else{
  const rows=document.createDocumentFragment();
  for(const r of manual.data||[]){
   const tr=document.createElement('tr');td(tr,reasons[r.reason]||'Otro problema');td(tr,r.description||'Sin descripción');td(tr,(modules[r.module]||'API')+' · '+(pages[r.page]||'Temporu'));td(tr,r.browser);td(tr,new Date(r.created_at).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}));td(tr,r.resolved_at?'Atendido':'Pendiente');rows.append(tr);
  }
  $('report-status').textContent=(manual.data||[]).length?'':'Todavía no hay reportes manuales.';
  $('report-rows').replaceChildren(rows);
 }
 }catch(e){if(e?.code==='42501')deny('Esta página es exclusiva del equipo de operación de Temporu.');else $('status').textContent='No se pudo consultar el monitoreo. Intenta de nuevo.';}
 finally{busy=false;$('refresh').disabled=false;}
}
try{
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm');
 client=createClient(supabaseConfig.url,supabaseConfig.anonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 const {data:{session}}=await client.auth.getSession();
 if(!session)deny('Entra con tu cuenta master de Temporu para consultar incidencias.');
 else {const {data,error}=await client.rpc('is_platform_master');if(error||data!==true)deny('Esta página es exclusiva del equipo de operación de Temporu.');else {$('refresh').hidden=false;$('refresh').onclick=load;await load();}}
}catch(_){$('status').textContent='No se pudo establecer la conexión. Recarga la página.';}
