// Absence return history release.
import {createAgendaNotifications,notificationButton} from '../agenda-notifications.js?v=20261230f5';
// The notification feed excludes activity by the signed-in actor on the server.
import {applyProUI,applyProBrandLabel} from './pro-ui.js?v=ecd1a0a3a3';
import {mountAdmin} from './panel.js?v=20261230f5';
import {mountProAccess} from './pro-access.js?v=c9984f47b5';
import {mountProWorkspace} from './pro-workspace.js?v=20261230f5';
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
function stat(label,value,kind=''){
  const box=el('div',null,'hcard pro-kpi'+(kind?' pro-kpi--'+kind:''));
  box.append(el('p',label,'sub'),el('h2',value));return box;
}
const dateLabel=new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const monthLabel=new Intl.DateTimeFormat('es-MX',{month:'short',year:'numeric',timeZone:'UTC'});
function prettyDate(iso){const d=new Date(iso+'T12:00:00Z');return Number.isNaN(+d)?iso:dateLabel.format(d);}
function monthTotals(report){
  const buckets=new Map();
  const start=new Date(report.from.slice(0,7)+'-01T12:00:00Z'),end=new Date(report.to.slice(0,7)+'-01T12:00:00Z');
  for(let d=start;d<=end&&buckets.size<13;d.setUTCMonth(d.getUTCMonth()+1)){
    const key=d.toISOString().slice(0,7);buckets.set(key,{month:key,confirmed:0,value:0});
  }
  for(const row of report.trend){
    const entry=buckets.get(row.period_month.slice(0,7));if(!entry)continue;
    entry.confirmed+=Number(row.confirmed||0);if(report.finance)entry.value+=Number(row.value||0);
  }
  return [...buckets.values()];
}
function occupancy(rows){
  const capacity=rows.reduce((n,r)=>n+Number(r.today_occupancy?.availableMinutes||0),0);
  const reserved=rows.reduce((n,r)=>n+Number(r.today_occupancy?.reservedMinutes||0),0);
  return {capacity,reserved,pct:capacity?Math.round(100*reserved/capacity):null};
}
function bar(value,max,label,kind=''){
  const limit=Math.max(1,Number(max)||0),actual=Math.max(0,Number(value)||0),clamped=Math.min(limit,actual);
  const track=el('div',null,'pro-meter'+(kind?' pro-meter--'+kind:''));track.setAttribute('role','meter');
  track.setAttribute('aria-label',label);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax',String(limit));track.setAttribute('aria-valuenow',String(clamped));
  const fill=el('span');fill.style.width=(100*clamped/limit)+'%';track.append(fill);return track;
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
  document.body.classList.remove('pro-global','pro-role-owner','pro-role-manager');
  const pad=el('div',null,'pad pro-entry');root.replaceChildren(pad);applyProUI(pad);
  pad.append(el('h1','Temporu Pro','h1'));
  const brands=[...new Set(scope.map(r=>r.brand_id))];
  const target=requested&&brands.includes(requested)?requested:!requested&&brands.length===1?brands[0]:null;
  if(target){
    applyProBrandLabel();
    const rows=scope.filter(r=>r.brand_id===target);
    const selected=new URL(location.href).searchParams.get('proLocal');
    const row=rows.find(x=>x.local_id===selected&&x.role_name!=='owner'&&canOperate(x));
    if(selected&&row){
      const member=asMember(row);
      const adapter={...data,team:{...data.team,
        businesses:async()=> (await data.proMyLocations()).filter(x=>x.brand_id===target&&x.role_name!=='owner').map(asMember),
        permissions:(bid)=>data.proOperationPermissions(bid),
        ...(row.role_name==='general_manager'?{notificationFeed:()=>data.proNotificationFeed(target),notificationAck:(_,ids)=>data.proNotificationAck(target,ids)}:{})
      }};
      mountAdmin(adapter,member,userId,row.role_name==='general_manager'?{brand:target,role:row.role_name,localName:row.local_name}:null);return;
    }
    if(rows.some(x=>['owner','general_manager'].includes(x.role_name))){mountProWorkspace(root,data,rows);return;}
    mountProDashboard(pad,data,rows);return;
  }
  if(!brands.length||requested){pad.append(el('p','No tienes acceso a esta marca.','sub')); }
  else {
    const picker=el('select');picker.append(el('option','Selecciona una marca'));picker.firstChild.value='';
    for(const id of brands){const option=el('option',scope.find(x=>x.brand_id===id)?.brand_name||'Marca');option.value=id;picker.append(option);}
    picker.addEventListener('change',()=>{if(picker.value){const url=new URL(location.href);url.searchParams.set('pro',picker.value);url.searchParams.delete('proLocal');location.assign(url.href);}});
    pad.append(picker);
  }
  pad.append(button('Ayuda · Reportar un problema',()=>window.TemporuMonitor?.open('pro')));
  if(data.passkeysConfigured)pad.append(button('Seguridad · Llaves de acceso',()=>location.assign('/app/login/?security=1&return='+encodeURIComponent(location.pathname+location.search))));
  pad.append(button('Cerrar sesión',async()=>{await data.signOut();location.reload();}));
}
function canOperate(row){return (row.permissions||[]).some(x=>['appointments','staff','catalog'].includes(x));}
function asMember(row){return {id:row.local_id,slug:row.slug,name:row.local_name,role:'admin',suspended:false};}
function openLocal(brand,local){
  const url=new URL(location.href);url.searchParams.set('pro',brand);url.searchParams.set('proLocal',local);url.searchParams.delete('n');url.searchParams.delete('team');location.assign(url.href);
}
export function mountProDashboard(root,data,scope){
  if(scope.some(x=>['owner','general_manager'].includes(x.role_name))){mountProWorkspace(root,data,scope);return;}
  document.body.classList.remove('pro-global','pro-role-owner','pro-role-manager');
  applyProUI(root,'pro-dashboard');
  const member=scope[0];if(!member){root.textContent='No tienes acceso a esta marca.';return;}
  applyProBrandLabel();
  const brand=member.brand_id,localOnly=member.role_name==='local_admin',isOwner=member.role_name==='owner';
  const allowed=member.permissions||[];
  const title=isOwner?'Resumen global':member.role_name==='general_manager'?'Gerencia general':'Tu sucursal';
  const heading=el('div',null,'pro-heading'),identity=el('div',null,'pro-identity');
  identity.append(el('h1',title,'h1 pro-entry-title'),el('p',localOnly?[member.brand_name,member.local_name].filter(Boolean).join(' · '):member.brand_name||'','sub pro-identity-name'));
  heading.append(identity);root.replaceChildren(heading);
  if(localOnly&&allowed.includes('appointments')&&data.team?.notificationFeed){
    const wrap=el('div');wrap.innerHTML=notificationButton();const bell=wrap.firstElementChild;heading.append(bell);
    const notices=createAgendaNotifications({data,bid:member.local_id,root:heading,canRead:()=>heading.isConnected});
    bell.onclick=()=>notices.show();void notices.refresh();
    const timer=setInterval(()=>{if(!heading.isConnected){clearInterval(timer);return;}if(document.visibilityState==='visible'&&document.getElementById('sheetbg')?.hidden!==false)void notices.refresh();},45000);
  }
  let accessPanel=null;
  if(isOwner&&new URL(location.href).searchParams.has('pro'))heading.append(button('Volver a mi agenda',()=>location.assign('/app/?n='+encodeURIComponent(scope.find(x=>x.local_id===brand)?.slug||''))));
  heading.append(button('Ayuda',()=>window.TemporuMonitor?.open('pro')));
  if(data.passkeysConfigured)heading.append(button('Seguridad',()=>location.assign('/app/login/?security=1&return='+encodeURIComponent(location.pathname+location.search))));
  if(!isOwner)heading.append(button('Cerrar sesión',async()=>{await data.signOut();location.reload();}));
  if(isOwner){
    const access=el('details');access.append(el('summary','Administradores y permisos'));
    const section=el('section');access.append(section);accessPanel=access;
    heading.append(button('Gestionar accesos',()=>{access.open=true;access.scrollIntoView({block:'start'});access.querySelector('summary').focus({preventScroll:true});}));
    access.addEventListener('toggle',()=>{if(access.open&&!section.childNodes.length)mountProAccess(section,data,brand);});
  } else {
    const locals=scope.filter(canOperate);
    if(locals.length){root.append(el('h2',localOnly?'Agenda de tu sucursal':'Operar sucursales','pro-section pro-ops-title'));const ops=el('div',null,'pro-ops');for(const row of locals)ops.append(button('Abrir '+(row.local_name||'sucursal'),()=>openLocal(brand,row.local_id),localOnly?'btn primary':'btn outline'));root.append(ops);}
  }
  if(!allowed.includes('statistics')){root.append(el('p','El dueño todavía no te ha autorizado a consultar estadísticas.','sub'));if(accessPanel)root.append(accessPanel);return;}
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
  const status=el('p',null,'sub pro-report-status');status.setAttribute('role','status');const content=el('div',null,'pro-report');
  const retry=button('Reintentar',refresh);retry.hidden=true;
  const reportError=button('Reportar un problema',()=>window.TemporuMonitor?.open('pro'));reportError.hidden=true;
  root.append(controls,filters,dates,status,retry,reportError,content);if(accessPanel)root.append(accessPanel);
  let sequence=0, locationsKnown=false;
  select.addEventListener('change',()=>{local=select.value||null;refresh();});
  period.addEventListener('change',()=>{if(mode!=='executive')return;syncMode();if(dates.hidden)refresh();});
  function args(exporting=false){
    const [start,end]=period.value==='custom'?[from.value,to.value]:range(period.value);
    return {p_brand:brand,p_local:local,p_from:start,p_to:end,p_export:exporting};
  }
  async function refresh(){
    const request=++sequence;retry.hidden=true;reportError.hidden=true;content.replaceChildren();
    const query=args();
    if(period.value==='custom'&&(!query.p_from||!query.p_to||query.p_to<query.p_from||query.p_from<'1901-01-01'||query.p_to>'9998-12-31'||(new Date(query.p_to)-new Date(query.p_from))/86400000>365)){
      status.textContent='Elige un periodo válido de hasta 366 días.';content.setAttribute('aria-busy','false');return;
    }
    status.textContent='Cargando resumen…';content.setAttribute('aria-busy','true');
    try{
      const report=await data.proDashboard(query);
      if(sequence!==request||!root.isConnected)return;
      status.textContent='';content.setAttribute('aria-busy','false');
      if(!locationsKnown){
        if(!localOnly){const all=el('option','Todas las sucursales');all.value='';select.append(all);}
        for(const row of report.locations){const opt=el('option',row.name);opt.value=row.id;select.append(opt);}
        select.value=local||'';locationsKnown=true;
      }
      renderReport(report,query);
    }catch(error){if(sequence===request&&root.isConnected){status.textContent=error.message||'No se pudo cargar el resumen.';content.setAttribute('aria-busy','false');retry.hidden=false;reportError.hidden=false;}}
  }
  function renderReport(report,query){
    const rows=report.locations;
    content.append(el('p',mode==='operational'?'Operación de hoy · '+prettyDate(report.today):prettyDate(report.from)+' – '+prettyDate(report.to),'sub pro-report-date'));
    const kpis=el('div',null,'pro-grid pro-kpis');content.append(kpis);
    if(mode==='operational'){
      const oc=occupancy(rows);
      kpis.append(stat('Citas confirmadas hoy',num.format(sum(rows,'today_confirmed')),'primary'),stat('Citas con horario transcurrido',num.format(sum(rows,'today_elapsed'))),stat('Citas por transcurrir',num.format(sum(rows,'today_upcoming'))),stat('Canceladas hoy',num.format(sum(rows,'today_cancelled'))),stat('Ocupación prevista hoy',oc.pct===null?'Sin capacidad':oc.pct+'%','occupancy'));
    } else {
      if(report.finance){const count=sum(rows,'confirmed'),value=sum(rows,'value');kpis.append(stat('Valor de citas confirmadas',money.format(value),'value'),stat('Ticket promedio reservado',count?money.format(value/count):'—'));}
      const count=sum(rows,'confirmed'),previous=sum(rows,'previous_count');
      kpis.append(stat('Citas confirmadas',num.format(count),report.finance?'':'primary'),stat('Canceladas',num.format(sum(rows,'cancelled'))),stat('Profesionales activos',num.format(sum(rows,'professionals'))),stat('Cambio frente al periodo anterior',previous?((count>previous?'+':'')+Math.round((count-previous)*100/previous)+'%'):'Sin comparación'));
    }
    content.append(el('h2',localOnly?'Detalle de tu sucursal':'Por sucursal','pro-section'));
    const locationGrid=el('div',null,'pro-grid pro-locations-grid');content.append(locationGrid);
    if(!rows.length)locationGrid.append(el('p','No hay sucursales disponibles para este resumen.','sub'));
    for(const r of rows){
      const card=el('div',null,'hcard pro-card');card.append(el('h3',r.name));
      if(mode==='operational'){
        const oc=occupancy([r]);card.append(el('p',r.today_confirmed+' confirmadas · '+r.today_upcoming+' por transcurrir · '+r.today_cancelled+' canceladas','sub'));
        card.append(el('p','Ocupación de hoy: '+(oc.pct===null?'Sin capacidad':oc.pct+'%'),'sub'));
        if(oc.pct!==null)card.append(bar(oc.reserved,oc.capacity,'Minutos reservados respecto a la capacidad de '+r.name,'occupancy'));
      }else{
        card.append(el('p',r.confirmed+' confirmadas · '+r.cancelled+' canceladas','sub'),bar(r.confirmed,Math.max(1,...rows.map(x=>Number(x.confirmed))),'Citas confirmadas de '+r.name));
        if(report.finance)card.append(el('p',money.format(r.value),'pro-location-value'));
      }
      locationGrid.append(card);
    }
    if(mode==='executive'){
      content.append(el('h2','Evolución mensual','pro-section'));
      const trendGrid=el('div',null,'hcard pro-trend-chart');content.append(trendGrid);
      const months=monthTotals(report),max=Math.max(1,...months.map(r=>r.confirmed));
      if(!report.trend.length)trendGrid.append(el('p','No hay citas confirmadas en el periodo.','sub'));
      if(report.trend.length){
        for(const r of months){const label=monthLabel.format(new Date(r.month+'-01T12:00:00Z')),row=el('div',null,'pro-trend-row'),numbers=el('div',null,'pro-trend-numbers');
          numbers.append(el('strong',num.format(r.confirmed)+(r.confirmed===1?' cita':' citas')));if(report.finance)numbers.append(el('span',money.format(r.value),'sub'));
          row.append(el('span',label,'pro-month'),bar(r.confirmed,max,'Citas confirmadas en '+label),numbers);trendGrid.append(row);
        }
      }
      const names=new Map(rows.map(r=>[r.id,r.name]));
      for(const [kind,label] of [['staff','Profesionales'],['service','Servicios']]){
        const details=el('details');details.append(el('summary',label));
        const entries=report.breakdown.filter(x=>x.kind===kind);if(!entries.length)details.append(el('p','Sin actividad en este periodo.','sub'));
        for(const r of entries){const line=el('div',null,'pro-breakdown-row');line.append(el('span',r.label),el('small',names.get(r.business_id)||'','sub'),el('strong',num.format(r.confirmed)+' citas'+(report.finance?' · '+money.format(r.value):'')));details.append(line);}
        content.append(details);
      }
    }
    if(report.export)content.append(button('Descargar reporte CSV',async()=>{
      const exporting=sequence;status.textContent='Preparando reporte…';
      try{const exported=await data.proDashboard({...query,p_export:true});if(sequence===exporting&&root.isConnected){download(exported);status.textContent='';}}catch(error){if(sequence===exporting&&root.isConnected)status.textContent=error.message||'No se pudo descargar el reporte.';}
    }));
    content.append(el('p',mode==='operational'?'La ocupación usa horarios y bloqueos vigentes.':report.finance?'Los importes representan citas confirmadas, no ingresos cobrados.':'El resumen incluye las citas confirmadas y canceladas del periodo.','sub pro-report-note'));
  }
  refresh();
}


