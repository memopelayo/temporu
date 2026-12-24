import {ORIGIN_DISCLOSURE} from './booking-origin.js';
import {calculateStats,hasAdvancedStats,statsRange} from './statistics.js';
import {esc,money} from './util.js';
import {ic} from './icons.js';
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
const options=(items,selected)=>'<option value="">Todos</option>'+items.map(i=>'<option value="'+esc(i.id)+'"'+(i.id===selected?' selected':'')+'>'+esc(i.name)+'</option>').join('');
export function reportFor(state,ui,today) {
  const plan=state.business.plan;
  const range=statsRange(plan,ui.statsPeriod,today,ui.statsFrom,ui.statsTo);
  return calculateStats(state.appointments,plan,range,today,{staff:ui.statsStaff,service:ui.statsService});
}
export function statsRemoteMessage(remote) {
  return remote?.status==='error'?'<p class="note" role="status">No se pudo cargar el reporte. No se muestran cifras parciales.</p><button type="button" class="btn outline sm" data-stats-retry>Reintentar</button>':'<p class="sub" role="status">Cargando estadísticas…</p>';
}
export function renderStatistics(state,ui,today,remote=undefined) {
  const online=remote!==undefined, advanced=hasAdvancedStats(state.business.plan), s=online?remote?.report:reportFor(state,ui,today);
  const r=s?.range||statsRange(state.business.plan,ui.statsPeriod,today,ui.statsFrom,ui.statsTo);
  const periods=[['today','Hoy'],['week','Semana'],['month','Mes'],...(advanced?[['quarter','90 días'],['custom','Fechas']]:[])];
  const buttons='<div class="segm stats-period">'+periods.map(([id,label])=>'<button type="button" data-stats-period="'+id+'" class="'+(ui.statsPeriod===id?'on':'')+'">'+label+'</button>').join('')+'</div>';
  const dateFields=advanced&&ui.statsPeriod==='custom'?'<div class="stats-filters"><label>Desde<input type="date" id="stats-from" value="'+esc(r.from)+'"></label><label>Hasta<input type="date" id="stats-to" value="'+esc(r.to)+'"></label><button type="button" class="btn outline sm" data-stats-apply>Aplicar fechas</button></div>':'';
  const filters=advanced?'<div class="stats-filters"><label>Profesional<select id="stats-staff">'+options(state.staff||[],ui.statsStaff)+'</select></label><label>Servicio<select id="stats-service">'+options(state.services||[],ui.statsService)+'</select></label></div>':'';
  let report='<h1 class="h1" style="font-size:28px">Estadísticas</h1><p class="sub">'+esc(state.business.name)+' · '+esc(r.from)+' al '+esc(r.to)+' · MXN</p>'+buttons+dateFields+filters;
  if(!s)return report+statsRemoteMessage(remote);
  report+=statCards(s)+(!online&&(state.appointments||[]).length>=1000?'<p class="note">El historial cargado puede estar incompleto. Las cifras son parciales; la exportación está deshabilitada.</p>':'');
  if(!advanced) return report+'<div class="chart"><h3>'+ic('lock',16)+' Reportes detallados</h3><p class="sub">Servicios, equipo, comparativas y descargas disponibles en Temporu Team.</p></div>';
  const pct=s.previousValue>0?Math.round((s.value-s.previousValue)/s.previousValue*100):null;
  report+='<div class="chart"><h3>Comparación con periodo anterior</h3><div class="sr"><span>'+esc(s.previous.from)+' al '+esc(s.previous.to)+'</span><b>'+money(s.previousValue)+'</b></div><p class="sub">'+(pct===null?'No hay base anterior para calcular una variación.':(pct>0?'+':'')+pct+'% en valor de citas confirmadas')+'</p></div>';
  report+=details('Servicios con mayor valor',s.services,true)+details('Rendimiento del equipo',s.staff,true)+details('Días con mayor valor',s.days)+details('Valor por hora de inicio',s.hours)+details('Canal de agenda',s.channels)+originsCard(s.origins);
  report+='<div class="chart"><h3>Clientes en el periodo</h3><div class="sr"><span>Sin reserva anterior en historial</span><b>'+s.newClients+'</b></div><div class="sr"><span>Con reserva anterior en historial</span><b>'+s.returningClients+'</b></div><p class="helper">Recurrencia de reservas, no de visitas realizadas.</p></div>';
  const disabled=!online&&(state.appointments||[]).length>=1000?' disabled':'';
  return report+'<p class="helper">'+(online?'Reporte consolidado desde el servidor.':'Reporte local sobre la agenda de este dispositivo.')+' Ocupación histórica pendiente.</p><button type="button" class="btn outline" data-stats-export'+disabled+'>Descargar CSV</button><button type="button" class="btn outline" data-stats-print'+disabled+'>Imprimir / guardar PDF</button>';
}
