import {esc} from './util.js?v=4eeeb7f0e3';
const STAGES={nuevo:'Nuevo',contactado:'Contactado',interesado:'Interesado',demo:'Demo / prueba',convertido:'Convertido',no_interesado:'No interesado',futuro:'Más adelante'};
const MAIL={none:'Sin confirmación automática',claimed:'Confirmación en proceso; revisar si permanece así',sent:'Confirmación enviada',failed:'No se pudo enviar; revisar',uncertain:'Envío sin confirmar; revisar antes de reenviar'};
const SOURCES={herramientas:'Herramientas',manual:'Manual',referido:'Referido',importacion:'Importación',mapa:'Mapa comercial'};
const DIV={negocios:'Negocios',salud:'Salud'};
const date=v=>v?new Date(v).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'}):'';
const opts=(values,current)=>Object.entries(values).map(([k,v])=>'<option value="'+esc(k)+'"'+(current===k?' selected':'')+'>'+esc(v)+'</option>').join('');
export const masterLeadsFrame=()=>'<section id="master-leads" aria-label="Leads"><p class="md-empty" role="status">Cargando leads…</p></section>';
const csvCell=v=>'"'+String(v??'').replace(/^[\s\u0000-\u001f]*[=+\-@]/,m=>"'"+m).replace(/"/g,'""')+'"';
// RFC 4180-style CSV, including quoted commas, escaped quotes and newlines.
export function parseLeadCsv(text){
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else if(quoted||cell===''){quoted=!quoted;}else throw Error('CSV inválido.');}
  else if(!quoted&&c===','){row.push(cell);cell='';}
  else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';}
  else cell+=c;
 }
 if(quoted)throw Error('CSV inválido: comillas sin cerrar.');
 row.push(cell);if(row.some(Boolean))rows.push(row);
 if(!rows.length)return [];
 const headers=rows.shift().map(v=>v.replace(/^\ufeff/,'').trim().toLowerCase());
 if(!headers.includes('email')||new Set(headers).size!==headers.length)throw Error('El CSV necesita una columna email y encabezados únicos.');
 if(rows.length>100)throw Error('Importa hasta 100 contactos por archivo.');
 return rows.map(r=>{const o=Object.fromEntries(headers.map((k,i)=>[k,(r[i]||'').trim()]));if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)||o.email.length>254)throw Error('Revisa los correos antes de importar.');return {email:o.email,name:o.name||'',phone:o.phone||'',profession:o.profession||'',source:'importacion'};});
}
export function mountMasterLeads(root,{data,scopes=null}){
 if(!root)return ()=>{};
 let alive=true,seq=0,division='',rows=[],stats={},total=0,selected='',query='',filter='',due=false,offset=0,busy=false;
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const aliveAt=n=>alive&&n===seq;
 const err=e=>{if(alive&&root.querySelector('[data-lead-feedback]'))root.querySelector('[data-lead-feedback]').textContent=e?.message||'No se pudo completar la acción.';};
 const panel=()=>root.querySelector('[data-lead-detail]');
 function view(){
  if(!alive)return;
  root.innerHTML='<header class="md-section-head"><h2>Leads</h2><span>'+total+' prospectos</span></header><div class="ml-head"><div class="ml-tabs" aria-label="División">'+scopes.map(d=>'<button type="button" class="btn '+(d===division?'primary':'outline')+'" data-lead-division="'+d+'">'+DIV[d]+'</button>').join('')+'</div><button class="btn outline" data-lead-import>Importar CSV</button><input data-lead-file type="file" accept=".csv,text/csv" hidden><button class="btn outline" data-lead-export>Exportar CSV</button><button class="btn primary" data-lead-new>+ Nuevo lead</button></div><div class="ml-kpis">'+[['Total',total],['Nuevos',stats.counts?.nuevo||0],['Por contactar',stats.due||0],['Convertidos',stats.counts?.convertido||0]].map(([label,n])=>'<div class="md-card"><small>'+label+'</small><strong>'+n+'</strong></div>').join('')+'</div><p role="status" class="ml-feedback" data-lead-feedback></p><section class="md-card ml-list"><div class="ml-filters"><label>Buscar en esta página<input data-lead-query type="search" placeholder="Nombre o correo" value="'+esc(query)+'"></label><label>Estado<select data-lead-filter><option value="">Todos</option>'+opts(STAGES,filter)+'</select></label><label class="ml-check"><input type="checkbox" data-lead-due '+(due?'checked':'')+'> Seguimiento pendiente</label></div><div data-lead-rows></div><div class="ml-page"><button class="btn outline" data-lead-prev '+(!offset?'disabled':'')+'>Anterior</button><small>'+Math.min(offset+1,total)+'–'+Math.min(offset+rows.length,total)+' de '+total+'</small><button class="btn outline" data-lead-next '+(offset+rows.length>=total?'disabled':'')+'>Siguiente</button></div></section><section data-lead-detail></section>';
  renderRows();
 }
 function renderRows(){
  const matching=rows.filter(r=>(!filter||r.stage===filter)&&(!due||(r.next_contact&&r.next_contact<=today&&!['convertido','no_interesado'].includes(r.stage)))&&(!query||[r.name,r.email,r.phone,r.profession].some(v=>String(v).toLowerCase().includes(query.toLowerCase()))));
  root.querySelector('[data-lead-rows]').innerHTML=matching.length?matching.map(r=>'<button class="ml-row" type="button" data-lead-id="'+esc(r.id)+'"><span><strong>'+esc(r.name||r.email)+'</strong><small>'+esc(r.name?r.email:(r.profession||SOURCES[r.source]))+'</small></span><span><small>'+esc(SOURCES[r.source]||r.source)+(r.tool?' · '+esc(r.tool):'')+'</small><span class="ml-chip">'+esc(STAGES[r.stage])+'</span>'+(r.next_contact?'<small>Próximo: '+esc(r.next_contact)+'</small>':'')+'</span></button>').join(''):'<p class="md-empty">No hay leads con estos filtros.</p>';
 }
 async function load(){
  const n=++seq;selected='';
  root.innerHTML='<p class="md-empty" role="status">Cargando leads…</p>';
  try{stats=await data.commercialLeadsList(division,100,offset);if(!aliveAt(n))return;rows=stats.rows||[];total=stats.total||0;view();}
  catch(e){if(aliveAt(n)){root.innerHTML='<p role="alert" class="md-empty">No se pudieron cargar los leads.</p><button class="btn outline" data-lead-retry>Reintentar</button>';}}
 }
 function newForm(){
  selected='';panel().innerHTML='<form class="md-card ml-detail" data-lead-form><h3>Nuevo lead · '+DIV[division]+'</h3><label>Nombre<input name="name" maxlength="160"></label><label>Correo electrónico<input name="email" type="email" maxlength="254" required></label><label>Teléfono (opcional)<input name="phone" type="tel" maxlength="40"></label><label>Actividad o especialidad<input name="profession" maxlength="120"></label><label>Origen<select name="source">'+opts({manual:'Contacto manual',referido:'Referido',mapa:'Mapa comercial'},'manual')+'</select></label><label>Nota<textarea name="note" maxlength="2000"></textarea></label><p class="ml-muted">Registrar un contacto no autoriza envíos comerciales automáticos. No ingreses datos de pacientes.</p><button class="btn primary" type="submit">Guardar lead</button></form>';panel().scrollIntoView({block:'nearest'});
 }
 async function detail(id){
  if(!rows.some(r=>r.id===id))return;selected=id;const r=rows.find(x=>x.id===id),snapshot=seq;
  const contact=r.contact_opt_in?'<p class="ml-muted">Solicitud de contacto registrada: '+esc(date(r.consent_at))+'</p>':'<p class="ml-muted">Sin consentimiento de captación web registrado. Verifica autorización antes de contactar.</p>';
  panel().innerHTML='<form class="md-card ml-detail" data-lead-form><h3>'+esc(r.name||r.email)+'</h3><p>'+esc(r.email)+' · '+esc(r.phone||'Sin teléfono')+'</p><p class="ml-muted">'+esc(DIV[r.division])+' · '+esc(SOURCES[r.source])+(r.tool?' · '+esc(r.tool):'')+'</p>'+contact+'<p class="ml-muted">Correo: '+esc(MAIL[r.confirmation_state]||MAIL.none)+'</p><a class="btn outline" href="mailto:'+encodeURIComponent(r.email)+'?subject='+encodeURIComponent('Temporu · Información')+'">Redactar correo</a><input name="id" type="hidden" value="'+esc(r.id)+'"><label>Estado<select name="stage">'+opts(STAGES,r.stage)+'</select></label><label>Próximo contacto<input name="next_contact" type="date" value="'+esc(r.next_contact||'')+'"></label><label>Nota de seguimiento<textarea name="note" maxlength="2000" placeholder="Resumen de la conversación"></textarea></label><button class="btn primary" type="submit">Guardar seguimiento</button><button type="button" class="btn outline" data-lead-delete>Eliminar contacto</button><h4>Historial</h4><div data-lead-notes role="status">Cargando notas…</div></form>';
  panel().scrollIntoView({block:'nearest'});
  try{const notes=await data.commercialLeadNotes(division,id);if(aliveAt(snapshot)&&selected===id)root.querySelector('[data-lead-notes]').innerHTML=notes.length?notes.map(n=>'<p class="ml-note"><small>'+esc(date(n.created_at))+'</small>'+esc(n.note)+'</p>').join(''):'<p class="ml-muted">Sin notas aún.</p>';}catch{if(aliveAt(snapshot)&&selected===id)root.querySelector('[data-lead-notes]').textContent='No se pudieron cargar las notas.';}
 }
 async function save(e){if(!e.target.matches('[data-lead-form]'))return;e.preventDefault();if(busy)return;busy=true;const f=e.target;const b=f.querySelector('[type=submit]');b.disabled=true;try{await data.commercialLeadSave(division,Object.fromEntries(new FormData(f)));await load();if(alive)root.querySelector('[data-lead-feedback]').textContent='Guardado.';}catch(e){err(e);b.disabled=false;}finally{busy=false;}}
 async function click(e){const b=e.target.closest('button');if(!b||busy)return;
  if(b.dataset.leadDivision){division=b.dataset.leadDivision;offset=0;query='';filter='';due=false;await load();}
  else if(b.hasAttribute('data-lead-retry'))await load();
  else if(b.hasAttribute('data-lead-new'))newForm();
  else if(b.hasAttribute('data-lead-import'))root.querySelector('[data-lead-file]').click();
  else if(b.dataset.leadId)detail(b.dataset.leadId);
  else if(b.hasAttribute('data-lead-prev')){offset=Math.max(0,offset-100);await load();}
  else if(b.hasAttribute('data-lead-next')){offset+=100;await load();}
  else if(b.hasAttribute('data-lead-delete')&&selected&&confirm('¿Eliminar definitivamente este contacto y sus notas?')){busy=true;try{await data.commercialLeadDelete(division,selected);offset=0;await load();}catch(e){err(e);}finally{busy=false;}}
  else if(b.hasAttribute('data-lead-export')){busy=true;try{let all=[];for(let i=0;i<total;i+=200){const page=await data.commercialLeadsList(division,200,i);all.push(...page.rows);if(!alive)return;}const keys=['name','email','phone','profession','source','tool','stage','next_contact','contact_opt_in'];const csv='\ufeff'+[keys.join(','),...all.map(r=>keys.map(k=>csvCell(r[k])).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='temporu-leads-'+division+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}catch(e){err(e);}finally{busy=false;}}
 }
 function input(e){if(e.target.hasAttribute('data-lead-query'))query=e.target.value;else if(e.target.hasAttribute('data-lead-filter'))filter=e.target.value;else if(e.target.hasAttribute('data-lead-due'))due=e.target.checked;else return;renderRows();}
 async function importFile(e){
  if(!e.target.hasAttribute('data-lead-file')||!e.target.files?.[0]||busy)return;
  const file=e.target.files[0];e.target.value='';busy=true;
  try{
   if(file.size>250000)throw Error('El archivo supera 250 KB.');
   const list=parseLeadCsv(await file.text());
   if(!list.length)throw Error('No hay contactos en el archivo.');
   if(!confirm('¿Importar '+list.length+' contactos a '+DIV[division]+'? Solo incluye contactos obtenidos legítimamente y no datos de pacientes.'))return;
   let ok=0,failed=0;
   for(const r of list){try{await data.commercialLeadSave(division,r);ok++;}catch{failed++;}}
   offset=0;await load();if(alive)root.querySelector('[data-lead-feedback]').textContent=ok+' importados; '+failed+' omitidos (duplicados o inválidos).';
  }catch(e){err(e);}finally{busy=false;}
 }
 root.addEventListener('change',importFile);root.addEventListener('click',click);root.addEventListener('submit',save);root.addEventListener('input',input);
 (async()=>{try{scopes=scopes||await data.commercialLeadScopes();if(!alive)return;if(!scopes.length){root.innerHTML='<p class="md-empty">No tienes acceso a Leads.</p>';return;}division=scopes[0];await load();}catch{if(alive)root.innerHTML='<p role="alert" class="md-empty">Leads no disponible. Verifica la configuración.</p>';}})();
 return ()=>{alive=false;seq++;root.removeEventListener('change',importFile);root.removeEventListener('click',click);root.removeEventListener('submit',save);root.removeEventListener('input',input);};
}
