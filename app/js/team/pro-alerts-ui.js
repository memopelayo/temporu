import {ic} from '../icons.js';
import {renderDetailNav,renderDetailContext} from './pro-analysis-ui.js?v=20261227pro4';
const states={resolve:'Resuelta',dismiss:'Descartada',reopen:'Reabierta',snooze:'Pospuesta',assign:'Asignada al gerente',unassign:'Asignación retirada'};
const categories={value_drop:['Rendimiento','trend-down'],demand_drop:['Demanda','chart-bar'],cancel_rate:['Cancelaciones','calendar-x'],capacity:['Capacidad','clock']};
const date=new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'});
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function glyph(name,size=20){const e=el('span');e.innerHTML=ic(name,size);return e.firstElementChild;}
function action(text,fn,cls='btn outline sm',name){const b=el('button',null,cls);b.type='button';b.onclick=fn;if(name)b.append(glyph(name,16));b.append(el('span',text));return b;}
function isSnoozed(a){return a.status==='pending'&&a.snoozed_until&&Date.parse(a.snoozed_until)>Date.now();}
function isPending(a){return a.status==='pending'&&!isSnoozed(a)&&(a.is_current||a.assigned);}
export function alertPendingCount(list){return list.filter(isPending).length;}
function stateText(a){if(a.status==='resolved')return 'Resuelta';if(a.status==='dismissed')return 'Descartada';if(isSnoozed(a))return 'Pospuesta';if(!a.is_current&&!a.assigned)return 'Ya no se detecta';return a.assigned?'Asignada':'Pendiente';}
function select(label,options,selected,onChange){const s=el('select');s.setAttribute('aria-label',label);for(const [value,text] of options){const o=el('option',text);o.value=value;s.append(o);}s.value=selected;s.onchange=()=>onChange(s.value);return s;}
function metric(label,value,cls=''){const b=el('div',null,'hcard pw-alert-stat '+cls);b.append(el('span',label,'sub'),el('strong',String(value)));return b;}
export function mountProAlertCenter(parent,{alerts,scope,owner,data,brand,onUpdate,onDetail,view={}}){
 let rows=alerts,tab=view.tab||'pending',local=view.local||'',priority=view.priority||'',category=view.category||'',selected=view.selected||null,busy=false;
 const root=el('section',null,'pw-alert-center');parent.append(root);
 const status=el('p',null,'pw-date');status.setAttribute('role','status');
 function filtered(){return rows.filter(a=>(tab==='pending'?isPending(a):tab==='snoozed'?isSnoozed(a):!isPending(a)&&!isSnoozed(a))&&(!local||a.local_id===local)&&(!priority||a.priority===priority)&&(!category||a.rule===category));}
 async function mutate(a,kind,assignee=null,days=1){
  if(busy)return;busy=true;status.textContent='Guardando…';
  try{await data.proAlertAction({p_brand:brand,p_id:a.id,p_action:kind,p_assignee:assignee,p_days:days});rows=await data.proAlertList(brand);if(!root.isConnected)return;onUpdate(rows);selected=null;status.textContent='Cambio registrado.';render();}
  catch(e){if(root.isConnected)status.textContent=e.message||'No se pudo guardar el cambio.';}
  finally{busy=false;}
 }
 function card(a){const b=el('button',null,'hcard pw-alert-card');b.type='button';b.onclick=()=>{selected=a.id;render();};const top=el('div',null,'pw-alert-top'),tag=el('span',a.priority==='high'?'Prioridad alta':'Atención','pw-priority'+(a.priority==='high'?' high':''));top.append(tag,el('span',stateText(a),'pw-date'));b.append(top);
  const line=el('div',null,'pw-alert-card-line'),text=el('div');text.append(el('strong',a.title),el('p',a.local_name,'sub'),el('p',a.detail,'pw-alert-description'));line.append(glyph(categories[a.rule]?.[1]||'warning-circle',22),text,glyph('caret-right',16));b.append(line);return b;}
 function detail(a){
  const back=()=>{selected=null;render();};renderDetailNav(root,[{label:'Alertas',action:back},{label:a.title}],back);renderDetailContext(root,a.title,a.local_name+' · '+stateText(a),categories[a.rule]?.[1]||'warning-circle');
  const info=el('div',null,'hcard pw-alert-detail');info.append(el('span',a.priority==='high'?'Prioridad alta':'Atención','pw-priority'+(a.priority==='high'?' high':'')),el('p',a.detail,'pw-alert-description'),el('p','Detectada '+date.format(new Date(a.first_seen)),'pw-date'),action('Ver datos de origen',()=>onDetail(a),'btn primary','chart-bar'));root.append(info);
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
 function render(){
  if(!root.isConnected)return;Object.assign(view,{tab,local,priority,category,selected});root.replaceChildren(status);const item=rows.find(x=>x.id===selected);
  if(item){detail(item);return;}
  const head=el('div',null,'pw-section-title');head.append(el('h2','Centro de alertas'),el('p','Situaciones que requieren una decisión o seguimiento.','sub'));root.append(head);
  const summary=el('div',null,'pw-alert-summary');summary.append(metric('Alta prioridad',rows.filter(a=>isPending(a)&&a.priority==='high').length,'high'),metric('Pendientes',alertPendingCount(rows)),metric('Resueltas',rows.filter(a=>a.status==='resolved').length));root.append(summary);
  const seg=el('div',null,'segm pw-alert-tabs');for(const [v,t] of [['pending','Pendientes'],['snoozed','Pospuestas'],['history','Historial']]){const b=action(t,()=>{tab=v;render();},v===tab?'on':'');b.setAttribute('aria-pressed',String(v===tab));seg.append(b);}root.append(seg);
  const filters=el('div',null,'pw-alert-filters');filters.append(select('Sucursal',[['','Todas las sucursales'],...scope.map(r=>[r.local_id,r.local_name])],local,v=>{local=v;render();}),select('Prioridad',[['','Todas las prioridades'],['high','Alta'],['normal','Atención']],priority,v=>{priority=v;render();}),select('Categoría',[['','Todas las categorías'],...Object.entries(categories).map(([k,v])=>[k,v[0]])],category,v=>{category=v;render();}));root.append(filters);
  const shown=filtered();if(!shown.length)root.append(el('p','No hay alertas en esta vista.','hcard sub pw-empty'));for(const a of shown)root.append(card(a));
  root.append(el('p','Alertas calculadas con datos de citas y disponibilidad. Se actualizan al abrir esta sección. No se envían notificaciones externas.','pw-date'));
 }
 render();
}
