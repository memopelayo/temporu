// Resumen de reservas, no de pagos. Solo usa datos ya visibles para el propietario.
import {normalizeBookingOrigin,bookingOriginLabel} from './booking-origin.js?v=beee3d9696';
import {addDays, diffDays, dow, weekStart, DOW_L} from './util.js?v=4eeeb7f0e3';
export const ADVANCED_PLANS = ['barberia','pro']; // ID persistido de Team = barberia
export const hasAdvancedStats = plan => ADVANCED_PLANS.includes(plan);
const validDate = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && addDays(x,0) === x;
const num = n => Number.isFinite(Number(n)) && Number(n) >= 0 ? Number(n) : 0;
export function statsRange(plan, period, today, from, to) {
  if (!validDate(today)) throw new Error('Fecha inválida');
  if (period === 'custom' && hasAdvancedStats(plan)) {
    if (!validDate(from)||!validDate(to)||from>to||diffDays(to,from)>365) throw new Error('Elige un periodo válido de hasta 366 días.');
    return {from,to};
  }
  if (period==='today') return {from:today,to:today};
  if (period==='week') return {from:weekStart(today),to:today};
  if (period==='quarter'&&hasAdvancedStats(plan)) return {from:addDays(today,-89),to:today};
  return {from:today.slice(0,7)+'-01',to:today};
}
const clean = rows => (rows||[]).filter(a => !a.example && validDate(a.date));
const confirmed = a => a.status==='confirmada';
const inRange = (a,r) => a.date>=r.from && a.date<=r.to;
const total = rows => rows.reduce((n,a)=>n+num(a.price),0);
function grouped(rows, key, label) {
  const groups = new Map();
  for (const a of rows) {
    const k = key(a), value = groups.get(k)||{id:k,label:label(a),count:0,value:0,minutes:0};
    value.count++; value.value+=num(a.price); value.minutes+=num(a.durationMin); groups.set(k,value);
  }
  return [...groups.values()].map(g=>({...g,perHour:g.minutes?g.value*60/g.minutes:null})).sort((a,b)=>b.value-a.value||b.count-a.count||a.label.localeCompare(b.label,'es'));
}
export function calculateStats(appointments, plan, range, today, filters = {}) {
  const rows = clean(appointments), advanced = hasAdvancedStats(plan);
  const useFilter = a => !advanced||((!filters.staff||a.staffId===filters.staff)&&(!filters.service||a.serviceId===filters.service));
  const relevant = rows.filter(useFilter);
  const selected = relevant.filter(a=>inRange(a,range)), live=selected.filter(confirmed);
  const next=relevant.filter(a=>confirmed(a)&&a.date>today&&a.date<=addDays(today,7));
  const value=total(live), result = {range, count:live.length,value,average:live.length?value/live.length:0,cancelled:selected.filter(a=>a.status==='cancelada').length,nextValue:total(next),nextCount:next.length};
  if (!advanced) return result;
  const previous={from:addDays(range.from,-(diffDays(range.to,range.from)+1)),to:addDays(range.from,-1)};
  const previousRows=relevant.filter(a=>confirmed(a)&&inRange(a,previous));
  const pastByClient=new Map();
  // Recurrencia de reservas, no asistencia. Historial completo de filtros para saber si ya reservó antes.
  for (const a of rows) if (confirmed(a)&&a.clientId&&a.date<range.from) pastByClient.set(a.clientId,true);
  const clients=new Set(live.map(a=>a.clientId).filter(Boolean));
  const returning=[...clients].filter(id=>pastByClient.has(id)).length;
  const channel=a=>a.source==='linea'?'En línea':a.source==='local'?'Manual':a.source==='sincita'?'Sin cita':'Desconocido';
  return {...result, previous, previousValue:total(previousRows), previousCount:previousRows.length,
    staff:grouped(live,a=>a.staffId||'unknown',a=>a.staffName||'Sin profesional'),
    services:grouped(live,a=>a.serviceId||'unknown',a=>a.serviceName||'Sin servicio'),
    days:grouped(live,a=>dow(a.date),a=>DOW_L[dow(a.date)]),
    hours:grouped(live,a=>/^\d{2}:\d{2}$/.test(a.start||'')?a.start.slice(0,2):'unknown',a=>/^\d{2}:\d{2}$/.test(a.start||'')?a.start.slice(0,2)+':00':'Sin hora'),
    channels:grouped(live,channel,channel),
    origins:grouped(live.filter(a=>a.source==='linea'),a=>normalizeBookingOrigin(a.bookingOrigin),a=>bookingOriginLabel(a.bookingOrigin)),
    newClients:clients.size-returning,returningClients:returning,
    unidentified:live.filter(a=>!a.clientId).length,
  };
}
// CSV agregado, sin datos de clientes, escapar fórmulas incluso si vienen de nombres de catálogo.
function cell(value) {
  let s=String(value??'');
  if (typeof value==='string'&&/^[\s\u0000-\u001f]*[=+@-]/.test(s)) s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
export function statsCsv(report,plan) {
  if (!hasAdvancedStats(plan)||!report.services) throw new Error('Disponible en Team y Pro');
  const rows=[['Periodo',report.range.from,report.range.to],['Métrica','Valor MXN / cantidad'],['Valor de citas confirmadas',report.value],['Citas confirmadas',report.count],['Canceladas',report.cancelled],['Importe promedio',Math.round(report.average)],['Valor de citas próximas 7 días',report.nextValue],['Valor periodo anterior',report.previousValue],['Clientes sin reserva anterior en historial',report.newClients],['Clientes con reserva anterior',report.returningClients],['Grupo','Nombre','Citas','Valor MXN','Minutos','Valor MXN/hora reservada']];
  for(const [k,label] of [['staff','Profesional'],['services','Servicio'],['days','Día'],['hours','Hora'],['channels','Canal de agenda'],['origins','Origen detectado (reservas en línea)']])
    for(const g of report[k]) rows.push([label,g.label,g.count,g.value,g.minutes,g.perHour===null?'':Math.round(g.perHour)]);
  if(report.occupancy){
    const o=report.occupancy;
    rows.push(['Capacidad programada',o.from,o.to],['Grupo','Nombre','Minutos disponibles','Minutos reservados','Minutos sin reservar']);
    for(const [group,items] of [['Total',[{...o,label:'Capacidad programada'}]],['Día',o.byDay],['Profesional',o.byStaff]])
      for(const r of items)rows.push([group,r.label,r.availableMinutes,r.reservedMinutes,r.freeMinutes]);
  }
  return '\ufeff' +rows.map(row=>row.map(cell).join(',')).join('\r\n');
}
