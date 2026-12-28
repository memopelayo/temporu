import {plannedOccupancy} from './occupancy.js?v=10eb8d3921';
import {observations} from './statistics-observations.js?v=e0ace905b8';
import {ORIGIN_DISCLOSURE} from './booking-origin.js?v=beee3d9696';
import {calculateStats,hasAdvancedStats,statsRange} from './statistics.js?v=31a5e75722';
import {esc,money,parseISO,MON_S} from './util.js?v=4eeeb7f0e3';
import {ic} from './icons.js?v=9435651878';
const dayLabel=iso=>{const d=parseISO(iso);return d.getDate()+' '+MON_S[d.getMonth()];};
const periodLabel=(from,to)=>from===to?dayLabel(from):dayLabel(from)+' al '+dayLabel(to);
const shownLabel=label=>/^\d{4}-\d{2}-\d{2}$/.test(label)?dayLabel(label):label;
const kpi=(name,value,accent=false)=>'<div class="kc'+(accent?' dark':'')+'"><div class="kl">'+esc(name)+'</div><div class="v">'+esc(value)+'</div></div>';
export function statCards(s) {
  return '<div class="kgrid stats-kgrid">'+kpi('Valor de citas confirmadas',money(s.value),true)+kpi('Citas confirmadas',s.count)+kpi('Importe promedio',money(s.average))+kpi('Cancelaciones',s.cancelled)+kpi('Próximos 7 días',money(s.nextValue))+'</div><p class="helper">Valor de reservas, no dinero cobrado. Datos de ejemplo excluidos.</p>';
}
const details=(title,rows,rate=false)=>'<details class="chart stats-detail"><summary>'+esc(title)+' '+ic('caret-right',16)+'</summary>'+(rows.length?rows.map(g=>'<div class="stats-ranking"><div class="sr"><span>'+esc(g.label)+'</span><b>'+money(g.value)+'</b></div><div class="stats-track"><i style="width:'+Math.round(g.value/Math.max(1,...rows.map(r=>r.value))*100)+'%"></i></div><p class="helper">'+g.count+' citas'+(rate&&g.perHour!==null?' · '+money(g.perHour)+'/h reservada':'')+'</p></div>').join(''):'<p class="sub">Sin citas confirmadas en este periodo.</p>')+'</details>';
function originsCard(rows) {
  const count=rows.reduce((sum,g)=>sum+g.count,0);
  return '<div class="chart"><h3>Origen de las reservaciones en línea</h3><p class="sub">'+count+' citas confirmadas en línea</p>'+
    (count?rows.slice().sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'es')).map(g=>'<div class="stats-ranking"><div class="sr"><span>'+esc(g.label)+'</span><b>'+g.count+' · '+Math.round(g.count/count*100)+'%</b></div><div class="stats-track"><i style="width:'+Math.round(g.count/count*100)+'%"></i></div></div>').join(''):'<p class="sub">Aún no hay reservaciones en línea en este periodo.</p>')+
    '<p class="helper">'+esc(ORIGIN_DISCLOSURE)+'</p></div>';
}
const hours=n=>Math.round(n/60*10)/10+' h';
function occupancyLine(r){
  const pct=r.availableMinutes?Math.round(r.reservedMinutes/r.availableMinutes*100):null;
  return '<div class="stats-ranking"><div class="sr"><span>'+esc(shownLabel(r.label))+'</span><b>'+(pct===null?'Sin horario':pct+'%')+'</b></div>'+(pct===null?'':'<div class="stats-track"><i style="width:'+pct+'%"></i></div><p class="helper">'+hours(r.reservedMinutes)+' reservadas de '+hours(r.availableMinutes)+'</p>')+'</div>';
}
function occupancyCard(o,filtered){
  const title='<div class="chart"><h3>Ocupación · próximos 7 días</h3>';
  if(filtered)return title+'<p class="sub">Selecciona Todos en Servicio para consultar la capacidad de agenda.</p></div>';
  if(!o)return title+'<p class="sub">Capacidad no disponible.</p></div>';
  return title+'<p class="sub">'+esc(periodLabel(o.from,o.to))+'</p>'+occupancyLine({...o,label:'Capacidad programada'})+
    '<div class="sr"><span>Horas sin reservar</span><b>'+hours(o.freeMinutes)+'</b></div>'+
    '<details class="stats-detail"><summary>Por día</summary>'+o.byDay.map(occupancyLine).join('')+'</details>'+
    '<details class="stats-detail"><summary>Por profesional</summary>'+o.byStaff.map(occupancyLine).join('')+'</details>'+
    '<p class="helper">Según horarios actuales, equipo activo y bloqueos. Excluye ejemplos; no mide asistencia ni garantiza huecos para un servicio específico. Independiente del periodo elegido.</p></div>';
}
function observationsCard(s){
  const notes=observations(s);
  return '<div class="chart"><h3>Observaciones</h3>'+(notes.length?'<ul>'+notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>':'<p class="sub">Aún no hay suficientes datos para destacar tendencias.</p>')+'<p class="helper">Lectura automática de tus reservas, no predicciones ni ingresos cobrados.</p></div>';
}
const options=(items,selected)=>'<option value="">Todos</option>'+items.map(i=>'<option value="'+esc(i.id)+'"'+(i.id===selected?' selected':'')+'>'+esc(i.name)+'</option>').join('');
export function reportFor(state,ui,today) {
  const plan=state.business.plan;
  const range=statsRange(plan,ui.statsPeriod,today,ui.statsFrom,ui.statsTo);
  const report=calculateStats(state.appointments,plan,range,today,{staff:ui.statsStaff,service:ui.statsService});
  if(hasAdvancedStats(plan))report.occupancy=(state.appointments||[]).length>=1000?null:plannedOccupancy(state,today,ui.statsStaff,ui.statsService);
  return report;
}
export function statsRemoteMessage(remote) {
  return remote?.status==='error'?'<p class="note" role="status">No se pudo cargar el reporte. No se muestran cifras parciales.</p><button type="button" class="btn outline sm" data-stats-retry>Reintentar</button>':'<p class="sub" role="status">Cargando estadísticas…</p>';
}
export function renderStatistics(state,ui,today,remote=undefined) {
  const online=remote!==undefined, advanced=hasAdvancedStats(state.business.plan), s=online?remote?.report:reportFor(state,ui,today);
  const r=s?.range||statsRange(state.business.plan,ui.statsPeriod,today,ui.statsFrom,ui.statsTo);
  const periods=[['today','Hoy'],['week','Semana'],['month','Mes'],...(advanced?[['quarter','90 días'],['custom','Fechas']]:[])];
  const buttons='<div class="segm stats-period">'+periods.map(([id,label])=>'<button type="button" data-stats-period="'+id+'" class="'+(ui.statsPeriod===id?'on':'')+'">'+label+'</button>').join('')+'</div>';
  const dateFields=advanced&&ui.statsPeriod==='custom'?'<div class="stats-filters"><label class="stats-field">Desde<div class="inp"><input type="date" id="stats-from" value="'+esc(r.from)+'"></div></label><label class="stats-field">Hasta<div class="inp"><input type="date" id="stats-to" value="'+esc(r.to)+'"></div></label><button type="button" class="btn outline sm" data-stats-apply>Aplicar fechas</button></div>':'';
  const filters=advanced?'<div class="stats-filters"><label class="stats-field">Profesional<div class="inp"><select id="stats-staff">'+options(state.staff||[],ui.statsStaff)+'</select></div></label><label class="stats-field">Servicio<div class="inp"><select id="stats-service">'+options(state.services||[],ui.statsService)+'</select></div></label></div>':'';
  let report='<div class="eyebrow">Semana</div><h1 class="h1" style="font-size:28px;margin-top:6px">Estadísticas</h1><p class="sub">'+esc(state.business.name)+' · '+esc(periodLabel(r.from,r.to))+' · MXN</p>'+buttons+dateFields+filters;
  if(!s)return report+statsRemoteMessage(remote);
  report+=statCards(s)+(s.count===0?'<p class="sub">Aún no hay citas confirmadas en este periodo.</p>':'')+(!online&&(state.appointments||[]).length>=1000?'<p class="note">El historial cargado puede estar incompleto. Las cifras son parciales; la exportación está deshabilitada.</p>':'');
  if(!advanced) return report+'<div class="chart"><h3>'+ic('lock',16)+' Reportes detallados</h3><p class="sub">Servicios, equipo, comparativas y descargas disponibles en Temporu Team.</p></div>';
  const pct=s.previousValue>0?Math.round((s.value-s.previousValue)/s.previousValue*100):null;
  report+='<div class="chart"><h3>Comparación con periodo anterior</h3><div class="sr"><span>'+esc(periodLabel(s.previous.from,s.previous.to))+'</span><b>'+money(s.previousValue)+'</b></div><p class="sub">'+(pct===null?'No hay base anterior para calcular una variación.':(pct>0?'+':'')+pct+'% en valor de citas confirmadas')+'</p></div>';
  report+=occupancyCard(s.occupancy,ui.statsService)+(online||(state.appointments||[]).length<1000?observationsCard(s):'');
  report+=details('Servicios con mayor valor',s.services,true)+details('Profesionales con mayor valor',s.staff,true)+details('Días con mayor valor',s.days)+details('Valor por hora de inicio',s.hours)+details('Canal de agenda',s.channels)+originsCard(s.origins);
  report+='<div class="chart"><h3>Clientes en el periodo</h3><div class="sr"><span>Sin reserva anterior en historial</span><b>'+s.newClients+'</b></div><div class="sr"><span>Con reserva anterior en historial</span><b>'+s.returningClients+'</b></div><p class="helper">Recurrencia de reservas, no de visitas realizadas.</p></div>';
  const disabled=!online&&(state.appointments||[]).length>=1000?' disabled':'';
  return report+'<button type="button" class="btn outline" data-stats-export'+disabled+'>Descargar CSV</button><button type="button" class="btn outline" data-stats-print'+disabled+'>Imprimir / guardar PDF</button>';
}
