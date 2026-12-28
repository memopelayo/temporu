import {addDays} from './util.js?v=4eeeb7f0e3';
import {hasAdvancedStats} from './statistics.js?v=31a5e75722';
export function statisticsRequest(state, ui, screen) {
  const plan=state.business.plan, advanced=hasAdvancedStats(plan), biz=screen==='negocio';
  const period=biz?'month':ui.statsPeriod;
  const args={bid:state.business.id,period,from:period==='custom'&&advanced?ui.statsFrom:null,to:period==='custom'&&advanced?ui.statsTo:null,
    staff:advanced&&!biz?ui.statsStaff||null:null,service:advanced&&!biz?ui.statsService||null:null};
  return {args,plan,key:JSON.stringify([screen,plan,args])};
}
const fields=['count','value','average','cancelled','nextCount','nextValue'];
const advancedFields=['previousValue','previousCount','newClients','returningClients','unidentified'];
const dimensions=['staff','services','days','hours','channels','origins'];
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const numeric=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
function range(r){if(!r||!date(r.from)||!date(r.to)||r.from>r.to)throw Error('Periodo no válido');return {from:r.from,to:r.to};}
export function projectStatistics(raw,request) {
  if(!raw||raw.businessId!==request.args.bid||raw.plan!==request.plan||raw.period!==request.args.period||raw.metric!=='booking_value_not_payment'||raw.currency!=='MXN'||!date(raw.today))throw Error('No se pudo verificar el reporte. Actualiza la agenda.');
  const report={range:range(raw.range),today:raw.today};
  if(request.args.period==='custom'&&(report.range.from!==request.args.from||report.range.to!==request.args.to))throw Error('Periodo no válido');
  for(const f of fields){if(!numeric(raw[f]))throw Error('Reporte no válido');report[f]=raw[f];}
  if(!hasAdvancedStats(request.plan))return report;
  report.previous=range(raw.previous);
  for(const f of advancedFields){if(!numeric(raw[f]))throw Error('Reporte no válido');report[f]=raw[f];}
  for(const d of dimensions){
    if(!Array.isArray(raw[d]))throw Error('Reporte no válido');
    report[d]=raw[d].map(g=>{
      if(!g||typeof g.id!=='string'||typeof g.label!=='string'||!numeric(g.count)||!numeric(g.value)||!numeric(g.minutes)||(g.perHour!==null&&!numeric(g.perHour)))throw Error('Reporte no válido');
      return {id:g.id,label:g.label,count:g.count,value:g.value,minutes:g.minutes,perHour:g.perHour};
    });
  }
  if(request.args.service){
    if(raw.occupancy!==null)throw Error('Capacidad no válida');
    report.occupancy=null;
  }else{
    const o=raw.occupancy;
    const keys=['availableMinutes','reservedMinutes','freeMinutes'];
    function totals(x){
      if(!x||keys.some(k=>!numeric(x[k])||!Number.isInteger(x[k]))||x.reservedMinutes+x.freeMinutes!==x.availableMinutes)throw Error('Capacidad no válida');
      return Object.fromEntries(keys.map(k=>[k,x[k]]));
    }
    if(!o||o.from!==addDays(raw.today,1)||o.to!==addDays(raw.today,7)||!Array.isArray(o.byDay)||!Array.isArray(o.byStaff)||o.byDay.length!==7)throw Error('Capacidad no válida');
    const rows=items=>items.map(x=>{
      if(!x||typeof x.id!=='string'||typeof x.label!=='string')throw Error('Capacidad no válida');
      return {id:x.id,label:x.label,...totals(x)};
    });
    const byDay=rows(o.byDay),byStaff=rows(o.byStaff),t=totals(o);
    if(byDay.some((x,i)=>x.id!==addDays(o.from,i))||new Set(byStaff.map(x=>x.id)).size!==byStaff.length||byStaff.some(x=>request.args.staff&&x.id!==request.args.staff)||[byDay,byStaff].some(list=>keys.some(k=>list.reduce((sum,x)=>sum+x[k],0)!==t[k])))throw Error('Capacidad no válida');
    report.occupancy={from:o.from,to:o.to,...t,byDay,byStaff};
  }
  return report;
}
// Keeps results tied to screen, tenant and exact query. Invalidated on navigation; no local fallback online.
export function createStatisticsLoader(fetch, notify) {
  let entry=null;
  return {
    get(request){return entry?.key===request.key?entry:null;},
    clear(){entry=null;},
    load(request) {
      if(entry?.key===request.key)return;
      const current={key:request.key,status:'loading',report:null};entry=current;
      Promise.resolve().then(()=>fetch(request.args)).then(raw=>{
        if(entry!==current)return;
        current.report=projectStatistics(raw,request);current.status='ready';notify();
      }).catch(()=>{
        if(entry!==current)return;
        current.status='error';current.report=null;notify();
      });
    }
  };
}
