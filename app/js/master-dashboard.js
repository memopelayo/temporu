import {esc} from './util.js?v=4eeeb7f0e3';
import {ic} from './icons.js?v=9435651878';

const int=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?Math.floor(v):null;
const fmt=v=>int(v)===null?'—':int(v).toLocaleString('es-MX');
export const planLabel=p=>({solo:'Solo',barberia:'Team',pro:'Pro'})[p]||'Otro';
const testsMap=overview=>new Map((overview?.businesses||[]).map(x=>[x.id,x]));
const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function masterBusinessMatches(row,filters={},state=null){
 const q=clean(filters.query),hay=clean([row.name,row.slug,row.giroLabel,planLabel(row.plan)].join(' '));
 if(filters.focus&&row.id!==filters.focus)return false;
 if(q&&!hay.includes(q))return false;
 if(filters.plan&&filters.plan!=='all'&&row.plan!==filters.plan)return false;
 if(filters.status==='test')return state?.test===true;
 if(filters.status==='paused')return row.planStatus==='consulta';
 if(filters.status==='active')return row.planStatus==='activo';
 return true;
}
export function masterDashboardModel({queue=null,overview=null,businesses=[]}={}){
 const counts=queue?.counts||{},pending=Array.isArray(queue?.pending)?queue.pending:null,attention=Array.isArray(queue?.attention)?queue.attention:null;
 const byId=testsMap(overview);
 const knownTests=overview?.businesses?businesses.filter(b=>byId.get(b.id)?.test===true).length:null;
 const plans=['solo','barberia','pro'].map(id=>({id,label:planLabel(id),count:businesses.filter(b=>b.plan===id).length}));
 const other=businesses.length-plans.reduce((n,x)=>n+x.count,0);
 if(other)plans.push({id:'other',label:'Otro',count:other});
 const system=overview?.system||null;
 return {total:int(counts.total),active:int(counts.active),paused:int(counts.paused),renewals:int(counts.renewals),
  pending,attention,overdue:pending?pending.filter(p=>p.overdue===true).length:null,plans,records:businesses.length,knownTests,
  system:system?{incidents:int(system.incidents),mailPending:int(system.mail_pending),mailProblem:int(system.mail_problem),checkedAt:system.checked_at}:null};
}
const glyph=(name)=>'<span class="md-icon" aria-hidden="true">'+ic(name,20)+'</span>';
function section(title,right=''){return '<div class="md-section-head"><h2>'+esc(title)+'</h2>'+right+'</div>';}
function countPill(n){return '<span class="md-count">'+fmt(n)+'</span>';}
export function masterKpis(model){
 const cells=[['Negocios registrados',model.total,'storefront','hero'],['Activos',model.active,'check-circle',''],['Por renovar · 30 días',model.renewals,'calendar',''],['Pausados',model.paused,'clock','']];
 return '<section class="md-kpis" aria-label="Indicadores">'+cells.map(([label,n,icon,tone])=>'<article class="md-kpi '+tone+'"><div class="md-kpi-top">'+glyph(icon)+'</div><strong>'+fmt(n)+'</strong><span>'+esc(label)+'</span></article>').join('')+'</section>';
}
export function masterPlanMix(model){
 return '<section class="md-card md-plan-card">'+section('Registros por plan','<button class="md-text-button" type="button" data-master-tab="negocios">Ver negocios '+ic('caret-right',14)+'</button>')
 + (model.records?'<div class="md-distribution" role="group" aria-label="Distribución por plan">'+model.plans.filter(p=>p.count).map(p=>'<span class="md-plan-'+p.id+'" style="width:'+100*p.count/model.records+'%" aria-label="'+esc(p.label)+': '+p.count+'"></span>').join('')+'</div>':'<div class="md-distribution md-empty-bar"></div>')
 +'<div class="md-plan-list">'+model.plans.map(p=>'<button type="button" class="md-plan-line" '+(p.id==='other'?'disabled':'data-master-filter-plan="'+p.id+'"')+'><span class="md-plan-dot md-plan-'+p.id+'"></span><span>'+esc(p.label)+'</span><strong>'+fmt(p.count)+'</strong>'+ic('caret-right',15)+'</button>').join('')+'</div>'
 +'<p class="md-caption">'+fmt(model.records)+' registros visibles'+(model.knownTests===null?'': ' · '+fmt(model.knownTests)+' clasificados como prueba')+'.</p></section>';
}
export function masterSystemSummary(model){
 const s=model.system;
 const rows=[['Incidencias pendientes',s?.incidents],['Correos en proceso',s?.mailPending],['Correos con problema',s?.mailProblem]];
 const known=s&&s.incidents!==null&&s.mailProblem!==null;
 const hasIssue=known&&(s.incidents>0||s.mailProblem>0);
 return '<section class="md-card md-system-card">'+section('Sistema','<button class="md-text-button" type="button" data-master-tab="sistema">Ver detalle '+ic('caret-right',14)+'</button>')
 +'<div class="md-health '+(!known?'unknown':hasIssue?'warn':'good')+'">'+glyph(!known||hasIssue?'warning-circle':'check-circle')+'<span>'+(!known?'Sin consulta confirmada':hasIssue?'Requiere atención':'Sin incidencias o errores de correo reportados')+'</span></div>'
 +'<div class="md-stat-list">'+rows.map(([label,n])=>'<div><span>'+esc(label)+'</span><strong>'+fmt(n)+'</strong></div>').join('')+'</div>'
 +'<p class="md-caption">Última consulta del sistema, no monitorización continua.</p></section>';
}
export function masterQueueFrame(model,accountRows,attentionRows,unavailableMessage=''){
 const total=model.pending&&model.attention?model.pending.length+model.attention.length:null;
 return '<section class="md-card md-queue" data-testid="master-work-queue">'+section('Qué atender hoy',countPill(total))
 +(unavailableMessage?'<p class="md-empty" role="status">'+esc(unavailableMessage)+'</p>':
 '<div class="md-queue-summary"><div><strong>'+fmt(model.overdue)+'</strong><span>Altas de más de 48 h</span></div><div><strong>'+fmt(model.attention?.length)+'</strong><span>Negocios por contactar</span></div></div>'
 +'<div class="md-queue-group"><h3>Altas pendientes '+countPill(model.pending?.length)+'</h3>'+(accountRows||'<p class="md-empty">No hay altas pendientes.</p>')+'</div>'
 +'<div class="md-queue-group"><h3>Seguimiento de negocios '+countPill(model.attention?.length)+'</h3>'+(attentionRows||'<p class="md-empty">No hay negocios que requieran seguimiento por citas.</p>')+'</div>')+'</section>';
}
export function masterFilterBar(filters,visible,total){
 const opt=(value,label,selected)=>'<option value="'+esc(value)+'"'+(selected===value?' selected':'')+'>'+esc(label)+'</option>';
 return '<div class="md-filter-panel"><div class="md-search">'+ic('magnifying-glass',19)+'<input id="master-search" type="search" aria-label="Buscar negocio" placeholder="Buscar negocio" value="'+esc(filters.query||'')+'"></div><div class="md-selects"><label>Plan<select id="master-filter-plan">'+[['all','Todos'],['solo','Solo'],['barberia','Team'],['pro','Pro']].map(([v,l])=>opt(v,l,filters.plan||'all')).join('')+'</select></label><label>Estado<select id="master-filter-status">'+[['all','Todos'],['active','Plan activo'],['paused','Pausado'],['test','Prueba']].map(([v,l])=>opt(v,l,filters.status||'all')).join('')+'</select></label></div>'
 +'<div class="md-filter-result"><span id="master-filter-count" aria-live="polite">'+fmt(visible)+' de '+fmt(total)+' registros</span><button class="md-text-button" type="button" data-master-clear-filters>Limpiar filtros</button></div></div>';
}
