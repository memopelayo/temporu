import {applyProUI} from './pro-ui.js';
import {mountAdmin} from './panel.js';
import {mountProAccess} from './pro-access.js';
// Pro mobile dashboards. All figures come from the permission-scoped report RPC.
const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0});
const num=new Intl.NumberFormat('es-MX');
function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text!==null&&text!==undefined)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function button(text,action,cls='btn outline'){
  const b=el('button',text,cls);b.type='button';b.addEventListener('click',action);return b;
}
function today(){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const get=key=>parts.find(x=>x.type===key).value;
  return get('year')+'-'+get('month')+'-'+get('day');
}
function offset(date,days){
  const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);
}
function range(period){
  const end=today();
  const starts={today:end,month:end.slice(0,8)+'01',quarter:offset(end,-89),year:end.slice(0,4)+'-01-01'};
  return [starts[period],end];
}
function sum(rows,key){return rows.reduce((n,x)=>n+Number(x[key]||0),0);}
function stat(label,value){
  const box=el('div',null,'hcard pro-kpi'+(label==='Valor de citas confirmadas'?' pro-kpi--value':''));box.append(el('p',label,'sub'),el('h2',value));return box;
}
function occupancy(rows){
  const capacity=rows.reduce((n,r)=>n+Number(r.today_occupancy?.availableMinutes||0),0);
  const reserved=rows.reduce((n,r)=>n+Number(r.today_occupancy?.reservedMinutes||0),0);
  return {capacity,reserved,pct:capacity?Math.round(100*reserved/capacity):null};
}
function bar(value,max){
  const meter=el('progress');meter.max=Math.max(1,max);meter.value=Math.max(0,value);meter.style.width='100%';meter.style.accentColor='var(--forest,#1B4332)';return meter;
}
function csvCell(value){
  let s=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';
}
function download(report){
  const names=new Map(report.locations.map(r=>[r.id,r.name]));
  const rows=[['Sección','Sucursal','Periodo o elemento','Citas confirmadas','Canceladas',...(report.finance?['Valor MXN']:[])]];
  const line=(section,local,label,count,cancelled,value)=>rows.push([section,local,label,count,cancelled,...(report.finance?[value]:[])]);
  const dates=report.from+' – '+report.to;
  for(const r of report.locations)line('Resumen',r.name,dates,r.confirmed,r.cancelled,r.value);
  for(const r of report.trend)line('Mes',names.get(r.business_id),r.period_month,r.confirmed,'',r.value);
  for(const r of report.breakdown)line(r.kind==='staff'?'Profesional':'Servicio',names.get(r.business_id),r.label,r.confirmed,'',r.value);
  const blob=new Blob(['\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='Temporu-Pro-'+report.from+'-'+report.to+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function mountProEntry(root,data,scope,requested,userId){
  const pad=el('div',null,'pad pro-entry');root.replaceChildren(pad);applyProUI(pad);
  pad.append(el('h1','Temporu Pro','h1'));
  const brands=[...new Set(scope.map(r=>r.brand_id))];
  const target=requested&&brands.includes(requested)?requested:!requested&&brands.length===1?brands[0]:null;
  if(target){
    const rows=scope.filter(r=>r.brand_id===target);
    const selected=new URL(location.href).searchParams.get('proLocal');
    const row=rows.find(x=>x.local_id===selected&&x.role_name!=='owner'&&canOperate(x));
    if(selected&&row){
      const member=asMember(row);
      const adapter={...data,team:{...data.team,
        businesses:async()=> (await data.proMyLocations()).filter(x=>x.brand_id===target&&x.role_name!=='owner').map(asMember),
        permissions:(bid)=>data.proOperationPermissions(bid)
      }};
      mountAdmin(adapter,member,userId);return;
    }
    mountProDashboard(pad,data,rows);return;
  }
  if(!brands.length||requested){pad.append(el('p','No tienes acceso a esta marca.','sub')); }
  else {
    const picker=el('select');picker.append(el('option','Selecciona una marca'));picker.firstChild.value='';
    for(const id of brands){const option=el('option',scope.find(x=>x.brand_id===id)?.brand_name||'Marca');option.value=id;picker.append(option);}
    picker.addEventListener('change',()=>{if(picker.value){const url=new URL(location.href);url.searchParams.set('pro',picker.value);url.searchParams.delete('proLocal');location.assign(url.href);}});
    pad.append(picker);
  }
  pad.append(button('Cerrar sesión',async()=>{await data.signOut();location.reload();}));
}
function canOperate(row){return (row.permissions||[]).some(x=>['appointments','staff','catalog'].includes(x));}
function asMember(row){return {id:row.local_id,slug:row.slug,name:row.local_name,role:'admin',suspended:false};}
function openLocal(brand,local){
  const url=new URL(location.href);url.searchParams.set('pro',brand);url.searchParams.set('proLocal',local);url.searchParams.delete('n');url.searchParams.delete('team');location.assign(url.href);
}
export function mountProDashboard(root,data,scope){
  applyProUI(root,'pro-dashboard');
  const member=scope[0];if(!member){root.textContent='No tienes acceso a esta marca.';return;}
  const brand=member.brand_id,localOnly=member.role_name==='local_admin',isOwner=member.role_name==='owner';
  const allowed=member.permissions||[];
  const title=isOwner?'Resumen global':member.role_name==='general_manager'?'Gerencia general':'Tu sucursal';
  const heading=el('div',null,'pro-heading');heading.append(el('h1',title,'h1 pro-entry-title'));root.replaceChildren(heading);
  if(isOwner&&new URL(location.href).searchParams.has('pro'))heading.append(button('Volver a mi agenda',()=>location.assign('/app/?n='+encodeURIComponent(scope.find(x=>x.local_id===brand)?.slug||''))));
  if(!isOwner)heading.append(button('Cerrar sesión',async()=>{await data.signOut();location.reload();}));
  if(isOwner){
    const access=el('details');access.append(el('summary','Administradores y permisos'));
    const section=el('section');access.append(section);root.append(access);
    access.addEventListener('toggle',()=>{if(access.open&&!section.childNodes.length)mountProAccess(section,data,brand);});
  } else {
    const locals=scope.filter(canOperate);
    if(locals.length){root.append(el('h2','Operar sucursales','pro-section'));const ops=el('div',null,'pro-ops');for(const row of locals)ops.append(button('Abrir '+(row.local_name||'sucursal'),()=>openLocal(brand,row.local_id)));root.append(ops);}
  }
  if(!allowed.includes('statistics')){root.append(el('p','El dueño todavía no te ha autorizado a consultar estadísticas.','sub'));return;}
  let mode=isOwner?'executive':'operational',local=localOnly?member.local_id:null;
  const select=el('select');select.setAttribute('aria-label','Sucursal');select.hidden=localOnly;
  const period=el('select');period.setAttribute('aria-label','Periodo');
  for(const [v,t] of [['today','Hoy'],['month','Este mes'],['quarter','Últimos 90 días'],['year','Este año'],['custom','Personalizado']]){
    const opt=el('option',t);opt.value=v;period.append(opt);
  }
  period.value=isOwner?'month':'today';
  const dates=el('div',null,'pro-dates');dates.hidden=true;
  const from=el('input'),to=el('input');from.type=to.type='date';from.setAttribute('aria-label','Desde');to.setAttribute('aria-label','Hasta');
  const field=(label,control)=>{const wrapper=el('label',label,'pro-field');wrapper.append(control);return wrapper;};
  [from.value,to.value]=range(period.value);dates.append(field('Desde',from),field('Hasta',to),button('Aplicar',refresh));
  const controls=el('div',null,'segm pro-modes');controls.setAttribute('role','group');controls.setAttribute('aria-label','Vista del resumen');
  const executive=button('Ejecutiva',()=>setMode('executive'),'');const operational=button('Operativa',()=>setMode('operational'),'');
  controls.append(executive,operational);
  const filters=el('div',null,'pro-filters'),localField=field('Sucursal',select),periodField=field('Periodo',period);
  localField.hidden=localOnly;filters.append(localField,periodField);
  function syncMode(){
    executive.setAttribute('aria-pressed',String(mode==='executive'));operational.setAttribute('aria-pressed',String(mode==='operational'));
    periodField.hidden=mode==='operational';period.hidden=mode==='operational';filters.hidden=localOnly&&mode==='operational';
    dates.hidden=mode==='operational'||period.value!=='custom';
  }
  function setMode(next){if(mode===next)return;mode=next;period.value=next==='executive'?'month':'today';syncMode();refresh();}
  syncMode();
  const status=el('p',null,'sub');status.setAttribute('role','status');const content=el('div');
  root.append(controls,filters,dates,status,content);
  let sequence=0, locationsKnown=false;
  select.addEventListener('change',()=>{local=select.value||null;refresh();});
  period.addEventListener('change',()=>{if(mode!=='executive')return;syncMode();if(dates.hidden)refresh();});
  function args(exporting=false){
    const [start,end]=period.value==='custom'?[from.value,to.value]:range(period.value);
    return {p_brand:brand,p_local:local,p_from:start,p_to:end,p_export:exporting};
  }
  async function refresh(){
    const request=++sequence;status.textContent='Cargando resumen…';content.replaceChildren();
    try{
      const report=await data.proDashboard(args());
      if(sequence!==request||!root.isConnected)return;
      status.textContent='';
      if(!locationsKnown){
        if(!localOnly){const all=el('option','Todas las sucursales');all.value='';select.append(all);}
        for(const row of report.locations){const opt=el('option',row.name);opt.value=row.id;select.append(opt);}
        select.value=local||'';locationsKnown=true;
      }
      renderReport(report);
    }catch(error){if(sequence===request&&root.isConnected)status.textContent=error.message||'No se pudo cargar el resumen.';}
  }
  function renderReport(report){
    const rows=report.locations;
    content.append(el('p',mode==='operational'?'Operación de hoy · '+report.today:report.from+' a '+report.to,'sub'));
    const kpis=el('div',null,'pro-grid pro-kpis');content.append(kpis);
    if(mode==='operational'){
      const oc=occupancy(rows);
      kpis.append(stat('Citas confirmadas hoy',num.format(sum(rows,'today_confirmed'))),stat('Citas con horario transcurrido',num.format(sum(rows,'today_elapsed'))),stat('Citas por transcurrir',num.format(sum(rows,'today_upcoming'))),stat('Canceladas hoy',num.format(sum(rows,'today_cancelled'))),stat('Ocupación prevista hoy',oc.pct===null?'Sin capacidad':oc.pct+'%'));
    } else {
      if(report.finance){const count=sum(rows,'confirmed'),value=sum(rows,'value');kpis.append(stat('Valor de citas confirmadas',money.format(value)),stat('Ticket promedio reservado',count?money.format(value/count):'—'));}
      const count=sum(rows,'confirmed'),previous=sum(rows,'previous_count');
      kpis.append(stat('Citas confirmadas',num.format(count)),stat('Canceladas',num.format(sum(rows,'cancelled'))),stat('Profesionales activos',num.format(sum(rows,'professionals'))),stat('Cambio frente al periodo anterior',previous?Math.round((count-previous)*100/previous)+'%':'Sin comparación'));
    }
    content.append(el('h2','Por sucursal','pro-section'));
    const locationGrid=el('div',null,'pro-grid pro-locations-grid');content.append(locationGrid);
    if(!rows.length)locationGrid.append(el('p','No hay sucursales disponibles para este resumen.','sub'));
    for(const r of rows){
      const card=el('div',null,'hcard pro-card');card.append(el('h3',r.name));
      if(mode==='operational'){
        const oc=occupancy([r]);card.append(el('p',r.today_confirmed+' confirmadas · '+r.today_upcoming+' por transcurrir · '+r.today_cancelled+' canceladas','sub'));
        card.append(el('p','Ocupación de hoy: '+(oc.pct===null?'Sin capacidad':oc.pct+'%'),'sub'));
        if(oc.pct!==null)card.append(bar(oc.reserved,oc.capacity));
      }else{
        card.append(el('p',r.confirmed+' confirmadas · '+r.cancelled+' canceladas','sub'),bar(r.confirmed,Math.max(1,...rows.map(x=>Number(x.confirmed)))));
        if(report.finance)card.append(el('p',money.format(r.value)));
      }
      locationGrid.append(card);
    }
    if(mode==='executive'){
      content.append(el('h2','Evolución mensual','pro-section'));
      const trendGrid=el('div',null,'pro-grid pro-trend-grid');content.append(trendGrid);
      if(!report.trend.length)trendGrid.append(el('p','No hay citas confirmadas en el periodo.','sub'));
      const names=new Map(rows.map(r=>[r.id,r.name]));
      const max=Math.max(1,...report.trend.map(r=>Number(r.confirmed)));
      for(const r of report.trend){const card=el('div',null,'hcard');card.append(el('p',r.period_month.slice(0,7)+' · '+names.get(r.business_id)),el('p',num.format(r.confirmed)+' citas'+(report.finance?' · '+money.format(r.value):''),'sub'),bar(r.confirmed,max));trendGrid.append(card);}
      for(const [kind,label] of [['staff','Profesionales'],['service','Servicios']]){
        const details=el('details');details.append(el('summary',label));
        for(const r of report.breakdown.filter(x=>x.kind===kind)){details.append(el('p',names.get(r.business_id)+' · '+r.label+' · '+r.confirmed+' citas'+(report.finance?' · '+money.format(r.value):''),'sub'));}
        content.append(details);
      }
    }
    if(report.export)content.append(button('Descargar reporte CSV',async()=>{
      status.textContent='Preparando reporte…';
      try{download(await data.proDashboard(args(true)));status.textContent='';}catch(error){status.textContent=error.message;}
    }));
    content.append(el('p','Los importes representan citas confirmadas. La ocupación usa horarios y bloqueos vigentes.','sub'));
  }
  refresh();
}
