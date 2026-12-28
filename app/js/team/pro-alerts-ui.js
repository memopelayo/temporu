import {runButtonAction} from '../booking-feedback.js?v=9161bdb5a6';
import {ic} from '../icons.js?v=9435651878';
import {renderDetailNav,renderDetailContext} from './pro-analysis-ui.js?v=ce239ef4e2';
const states={resolve:'Resuelta',dismiss:'Descartada',reopen:'Reabierta',snooze:'Pospuesta',assign:'Asignada al gerente',unassign:'Asignación retirada'};
const categories={value_drop:['Caída de valor','trend-down','problem'],demand_drop:['Menor demanda','chart-bar','problem'],cancel_rate:['Cancelaciones','calendar-x','problem'],capacity:['Capacidad al límite','clock','problem'],low_capacity:['Espacios disponibles','clock','opportunity'],demand_growth:['Crecimiento de citas','trend-up','achievement'],value_growth:['Crecimiento de valor','trend-up','achievement']};
const categoryLabels={problem:'Atención',opportunity:'Oportunidad',achievement:'Logro'};
const guidance={value_drop:'Revisa servicios, sucursales y profesionales antes de ajustar precios o promociones.',demand_drop:'Identifica los días con menor demanda y revisa la disponibilidad.',cancel_rate:'Consulta los días, servicios y profesionales donde se concentran las cancelaciones.',capacity:'Comprueba horarios y bloqueos antes de ampliar disponibilidad.',low_capacity:'Consulta los espacios libres. Considera una promoción puntual o ajustar horarios si conviene.',demand_growth:'Identifica qué servicios y profesionales impulsaron el crecimiento.',value_growth:'Revisa qué servicios contribuyeron al crecimiento del valor de las citas; no equivale a cobros.'};
function tagFor(a){const kind=categories[a.rule]?.[2]||'problem';return el('span',a.priority==='high'?(kind==='problem'?'Prioridad alta':categoryLabels[kind]+' · alta'):categoryLabels[kind],'pw-priority '+(a.priority==='high'?'high':kind));}
const date=new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'});
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function glyph(name,size=20){const e=el('span');e.innerHTML=ic(name,size);return e.firstElementChild;}
function action(text,fn,cls='btn outline sm',name){const b=el('button',null,cls);b.type='button';b.onclick=e=>runButtonAction(b,fn,e);if(name)b.append(glyph(name,16));b.append(el('span',text));return b;}
function isSnoozed(a){return a.status==='pending'&&a.snoozed_until&&Date.parse(a.snoozed_until)>Date.now();}
function isPending(a){return a.status==='pending'&&!isSnoozed(a)&&(a.is_current||a.assigned);}
export function alertPendingCount(list){return list.filter(isPending).length;}
function stateText(a){if(a.status==='resolved')return 'Resuelta';if(a.status==='dismissed')return 'Descartada';if(isSnoozed(a))return 'Pospuesta';if(!a.is_current&&!a.assigned)return 'Ya no se detecta';return a.assigned?'Asignada':'Pendiente';}
function select(label,options,selected,onChange){const s=el('select');s.setAttribute('aria-label',label);for(const [value,text] of options){const o=el('option',text);o.value=value;s.append(o);}s.value=selected;s.onchange=()=>onChange(s.value);return s;}
function metric(label,value,cls=''){const b=el('div',null,'hcard pw-alert-stat '+cls);b.append(el('span',label,'sub'),el('strong',String(value)));return b;}
export function mountProAlertCenter(parent,{alerts,scope,owner,data,brand,onUpdate,onDetail,view={}}){
 let rows=alerts,tab=view.tab||'pending',local=view.local||'',priority=view.priority||'',category=view.category||'',selected=view.selected||null,busy=false,settings=false,settingsScope='',settingsSeq=0;
 const root=el('section',null,'pw-alert-center');parent.append(root);
 const status=el('p',null,'pw-date');status.setAttribute('role','status');
 function filtered(){return rows.filter(a=>(tab==='pending'?isPending(a):tab==='snoozed'?isSnoozed(a):!isPending(a)&&!isSnoozed(a))&&(!local||a.local_id===local)&&(!priority||a.priority===priority)&&(!category||a.rule===category));}
 async function mutate(a,kind,assignee=null,days=1){
  if(busy)return;busy=true;status.textContent='Guardando…';
  try{await data.proAlertAction({p_brand:brand,p_id:a.id,p_action:kind,p_assignee:assignee,p_days:days});rows=await data.proAlertList(brand);if(!root.isConnected)return;onUpdate(rows);selected=null;status.textContent='Cambio registrado.';render();}
  catch(e){if(root.isConnected)status.textContent=e.message||'No se pudo guardar el cambio.';}
  finally{busy=false;}
 }
 function card(a){const b=el('button',null,'hcard pw-alert-card');b.type='button';b.onclick=()=>{selected=a.id;render();};const top=el('div',null,'pw-alert-top'),tag=tagFor(a);top.append(tag,el('span',stateText(a),'pw-date'));b.append(top);
  const line=el('div',null,'pw-alert-card-line'),text=el('div');text.append(el('strong',a.title),el('p',a.local_name,'sub'),el('p',a.detail,'pw-alert-description'));line.append(glyph(categories[a.rule]?.[1]||'warning-circle',22),text,glyph('caret-right',16));b.append(line);return b;}
 function detail(a){
  const back=()=>{selected=null;render();};renderDetailNav(root,[{label:'Alertas',action:back},{label:a.title}],back);renderDetailContext(root,a.title,a.local_name+' · '+stateText(a),categories[a.rule]?.[1]||'warning-circle');
  const info=el('div',null,'hcard pw-alert-detail');info.append(tagFor(a),el('p',a.detail,'pw-alert-description'),el('p',guidance[a.rule]||'Revisa los datos de origen para decidir cómo atenderla.','pa-alert-guidance'),el('p','Detectada '+date.format(new Date(a.first_seen)),'pw-date'),action('Ver datos de origen',()=>onDetail(a),'btn primary','chart-bar'));root.append(info);
  const controls=el('div',null,'hcard pw-alert-controls');
  if(a.status==='pending'){
   controls.append(action('Marcar como resuelta',()=>mutate(a,'resolve'),'btn outline','check-circle'),action('Descartar alerta',()=>mutate(a,'dismiss'),'btn outline','x-circle'));
   const days=select('Posponer',[['1','1 día'],['3','3 días'],['7','7 días']],'1',()=>{}),snooze=el('div',null,'pw-line');snooze.append(days,action('Posponer',()=>mutate(a,'snooze',null,Number(days.value)),'btn outline sm','clock'));controls.append(snooze);
   if(owner){
    if(a.assigned)controls.append(action('Retirar asignación',()=>mutate(a,'unassign'),'btn outline','users'));
    const area=el('div',null,'pw-assign');controls.append(area);
    data.proListAccess(brand).then(list=>{
      if(!area.isConnected)return;const managers=list.filter(x=>!x.local_id&&x.permissions?.includes('statistics')&&(!a.finance||x.permissions?.includes('finance')));
      if(!managers.length){area.append(el('p','No hay gerente con permiso para esta alerta.','sub'));return;}
      const who=select('Gerente autorizado',managers.map(x=>[x.user_id,x.email]),managers[0].user_id,()=>{});
      area.append(who,action('Asignar al gerente',()=>mutate(a,'assign',who.value),'btn outline','users'));
    }).catch(()=>{if(area.isConnected)area.append(el('p','No se pudieron consultar gerentes.','sub'));});
   }
  }else controls.append(action('Reabrir alerta',()=>mutate(a,'reopen'),'btn outline','arrow-counter-clockwise'));
  root.append(controls);
  if(a.history?.length){const history=el('div',null,'hcard pw-alert-history');history.append(el('h3','Historial'));for(const h of a.history){const line=el('div',null,'pw-history-row');line.append(el('strong',states[h.action]||h.action),el('span',(h.actor_role==='owner'?'Dueño':'Gerente general')+' · '+date.format(new Date(h.at)),'pw-date'));history.append(line);}root.append(history);}
 }
 function explain(){
  const box=el('details',null,'hcard pa-alert-help'),summary=el('summary','¿Cómo funcionan mis alertas?');box.append(summary,el('p','Temporu revisa datos reales al entrar a Pro y al actualizar esta sección. Tú decides qué situaciones te interesa conocer. No son estadísticas duplicadas ni mensajes de la administración de Temporu.','sub'));
  for(const [label,description] of [['Atención','Algo requiere revisión: bajó la demanda, aumentaron las cancelaciones o falta capacidad.'],['Oportunidad','Hay espacios disponibles que podrías aprovechar.'],['Logro','Un indicador creció; puedes investigar qué está funcionando.']]){const line=el('div',null,'pa-help-row');line.append(el('strong',label),el('p',description,'sub'));box.append(line);}
  box.append(el('p','Las alertas del mes se comparan con el periodo anterior equivalente. Las de ocupación usan la capacidad prevista de hoy. No se envían mensajes automáticos fuera de Temporu.','sub'));return box;
 }
 function settingField(label,control){const l=el('label',null,'pa-pref-field');l.append(el('span',label),control);return l;}
 function settingsPage(){
  const back=()=>{if(busy||dirty&&!window.confirm('¿Descartar los cambios sin guardar?'))return;settings=false;render();};
  renderDetailNav(root,[{label:'Alertas',action:back},{label:'Configuración'}],back);
  renderDetailContext(root,'Mis alertas','Preferencias personales · '+(owner?'Dueño Pro':'Gerente general'),'sliders-horizontal');
  root.append(el('p','Configura tus reglas para todas las sucursales o personaliza una en particular. Los cambios no modifican las preferencias del otro perfil; las alertas que te asignen siguen visibles.','sub'));
  const area=el('div',null,'pa-pref-area');let dirty=false;
  const scopeSelect=select('Configurar sucursal',[['','Todas las sucursales · regla general'],...scope.filter(r=>owner||r.permissions?.includes('statistics')).map(r=>[r.local_id,r.local_name])],settingsScope,v=>{
   if(busy||dirty&&!window.confirm('¿Descartar los cambios sin guardar?')){scopeSelect.value=settingsScope;return;}settingsScope=v;load();
  });
  root.append(settingField('Aplicar a',scopeSelect),area);
  function draw(rules){
   dirty=false;area.replaceChildren();const form=el('form',null,'pa-pref-form'),controls=[];
   for(const [kind,label] of [['problem','Atención'],['opportunity','Oportunidades'],['achievement','Logros']]){
    const list=rules.filter(r=>r.category===kind);if(!list.length)continue;const section=el('section',null,'pa-pref-group');section.append(el('h3',label));
    for(const r of list){
     const card=el('div',null,'hcard pa-pref-card'),title=el('div',null,'pa-pref-title'),name=el('div');name.append(el('strong',r.title),el('span',r.period,'pa-context'));title.append(glyph(categories[r.rule]?.[1]||'warning-circle'),name);
     const enabled=el('input');enabled.type='checkbox';enabled.checked=r.enabled;enabled.setAttribute('aria-label','Activar '+r.title);
     const toggle=settingField('Activa',enabled);toggle.classList.add('pa-pref-toggle');title.append(toggle);card.append(title);
     const threshold=el('input');threshold.type='number';threshold.min=String(r.min_threshold);threshold.max=String(r.max_threshold);threshold.step='1';threshold.required=true;threshold.value=String(r.threshold);threshold.setAttribute('aria-label','Umbral de '+r.title);
     const pri=select('Prioridad de '+r.title,[['auto','Automática'],['normal','Normal'],['high','Alta']],r.priority,()=>{dirty=true;});
     const fields=el('div',null,'pa-pref-fields');fields.append(settingField(r.comparison+' (%)',threshold),settingField('Prioridad',pri));card.append(fields);
     const inherited=el('input');inherited.type='checkbox';inherited.checked=!!r.inherited;inherited.setAttribute('aria-label','Usar regla general de '+r.title);
     if(settingsScope){const inherit=settingField('Usar regla general',inherited);inherit.classList.add('pa-pref-inherit');card.append(inherit);}
     const help=el('details',null,'pa-pref-example');help.append(el('summary','Cómo se calcula y ejemplo'),el('p',r.description,'sub'),el('p',r.example,'sub'));card.append(help);
     function state(){const lock=!!settingsScope&&inherited.checked;enabled.disabled=lock;threshold.disabled=lock||!enabled.checked;pri.disabled=lock||!enabled.checked;}
     enabled.onchange=()=>{dirty=true;state();};threshold.oninput=()=>{dirty=true;};inherited.onchange=()=>{dirty=true;state();};state();
     controls.push({r,enabled,threshold,pri,inherited});section.append(card);
    }form.append(section);
   }
   const save=el('button','Guardar configuración','btn primary');save.type='submit';const reset=action(settingsScope?'Heredar todas las reglas generales':'Restaurar valores recomendados',()=>{
    for(const {r,enabled,threshold,pri,inherited} of controls){if(settingsScope){inherited.checked=true;inherited.onchange();}else{enabled.checked=r.default_enabled;threshold.value=String(r.default_threshold);pri.value='auto';enabled.onchange();}}dirty=true;
   },'btn outline');form.append(save,reset);
   form.onsubmit=async e=>{
    e.preventDefault();if(busy)return;const target=settingsScope;
    const payload=controls.map(({r,enabled,threshold,pri,inherited})=>({rule:r.rule,enabled:enabled.checked,threshold:Number.isInteger(Number(threshold.value))&&Number(threshold.value)>=r.min_threshold&&Number(threshold.value)<=r.max_threshold?Number(threshold.value):r.threshold,priority:pri.value,inherited:!!target&&inherited.checked}));
    busy=true;save.disabled=scopeSelect.disabled=reset.disabled=true;status.textContent='Guardando preferencias…';
    try{
     const saved=await data.proSaveAlertPreferences({p_brand:brand,p_local:target||null,p_rules:payload});
     if(!root.isConnected)return;draw(saved);status.textContent='Configuración guardada.';
     try{rows=await data.proAlertList(brand);if(root.isConnected)onUpdate(rows);}catch(e){if(root.isConnected)status.textContent='Configuración guardada. Actualiza Alertas para ver los resultados.';}
    }catch(e){if(root.isConnected)status.textContent=e.message||'No se pudo guardar la configuración.';}
    finally{busy=false;save.disabled=scopeSelect.disabled=reset.disabled=false;}
   };
   area.append(form);
  }
  async function load(){const request=++settingsSeq;area.replaceChildren(el('p','Cargando reglas…','sub'));
   try{const result=await data.proAlertPreferences(brand,settingsScope||null);if(!root.isConnected||!settings||request!==settingsSeq)return;draw(result);}
   catch(e){if(root.isConnected&&settings&&request===settingsSeq)area.replaceChildren(el('p',e.message||'No se pudieron cargar las reglas.','sub'),action('Reintentar',load));}
  }
  load();
 }
 function render(){
  if(!root.isConnected)return;Object.assign(view,{tab,local,priority,category,selected});root.replaceChildren(status);if(settings){settingsPage();return;}const item=rows.find(x=>x.id===selected);
  if(item){detail(item);return;}
  const head=el('div',null,'pw-section-title pa-alert-heading'),heading=el('div');heading.append(el('h2','Centro de alertas'),el('p','Atención, oportunidades y logros del negocio.','sub'));head.append(heading);if(data.proAlertPreferences&&data.proSaveAlertPreferences)head.append(action('Configurar',()=>{settings=true;status.textContent='';render();},'btn outline sm','sliders-horizontal'));root.append(head);
  const summary=el('div',null,'pw-alert-summary');summary.append(metric('Alta prioridad',rows.filter(a=>isPending(a)&&a.priority==='high').length,'high'),metric('Pendientes',alertPendingCount(rows)),metric('Resueltas',rows.filter(a=>a.status==='resolved').length));root.append(summary);
  const seg=el('div',null,'segm pw-alert-tabs');for(const [v,t] of [['pending','Pendientes'],['snoozed','Pospuestas'],['history','Historial']]){const b=action(t,()=>{tab=v;render();},v===tab?'on':'');b.setAttribute('aria-pressed',String(v===tab));seg.append(b);}root.append(seg);
  const filters=el('div',null,'pw-alert-filters');filters.append(select('Sucursal',[['','Todas las sucursales'],...scope.map(r=>[r.local_id,r.local_name])],local,v=>{local=v;render();}),select('Prioridad',[['','Prioridad: todas'],['high','Alta'],['normal','Normal']],priority,v=>{priority=v;render();}),select('Categoría',[['','Categoría: todas'],...Object.entries(categories).map(([k,v])=>[k,v[0]])],category,v=>{category=v;render();}));root.append(filters);
  const shown=filtered();if(!shown.length)root.append(el('p','No hay alertas que coincidan con esta vista. Si ninguna regla se cumple, no se genera una alerta.','hcard sub pw-empty'));for(const a of shown)root.append(card(a));root.append(explain());
  root.append(el('p','Alertas calculadas con datos de citas y disponibilidad. Se actualizan al abrir esta sección. No se envían notificaciones externas.','pw-date'));
 }
 render();
}
