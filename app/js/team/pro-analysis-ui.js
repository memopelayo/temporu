import {ic} from '../icons.js?v=9435651878';

const num=new Intl.NumberFormat('es-MX'),mxn=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0}),dec=new Intl.NumberFormat('es-MX',{maximumFractionDigits:1});
export const n=v=>Number(v)||0;
const sum=(rows,key)=>rows.reduce((a,r)=>a+n(r[key]),0);
const pct=(a,b)=>b>0?100*a/b:null;
const percent=v=>v==null?'—':dec.format(v)+'%';
const delta=(a,b)=>b>0?((a>b?'+':'')+percent(100*(a-b)/b)+' vs. periodo anterior equivalente'):'Sin base de comparación';
const money=v=>mxn.format(n(v));
const keys=['confirmed','cancelled','previous_count','previous_cancelled','value','cancelled_value','previous_value'];
const aggregate=rows=>Object.fromEntries(keys.map(k=>[k,sum(rows,k)]));
const weekdays=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const fmtDate=new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',timeZone:'UTC'});
const dateLabel=d=>fmtDate.format(new Date(d+'T12:00:00Z'));
const dateObj=d=>new Date(d+'T12:00:00Z');
const startDate=(d,days)=>{const x=dateObj(d);x.setUTCDate(x.getUTCDate()+days);return x.toISOString().slice(0,10);};
const hourLabel=h=>String(h).padStart(2,'0')+':00';
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function glyph(name,size=18){const e=el('span');e.innerHTML=ic(name,size);return e.firstElementChild;}
function btn(label,fn,cls='btn ghost',iconName){const b=el('button',null,cls);b.type='button';b.onclick=fn;if(iconName)b.append(glyph(iconName));b.append(el('span',label));return b;}
export function renderDetailNav(parent,crumbs,onBack){
 const wrap=el('div',null,'pa-navigation'),back=btn('Volver',onBack,'pa-back','caret-left');
 back.setAttribute('aria-label','Volver a '+(crumbs.at(-2)?.label||'la vista anterior'));
 const nav=el('nav',null,'pa-breadcrumb');nav.setAttribute('aria-label','Ruta de navegación');
 for(const [i,c] of crumbs.entries()){
  if(i)nav.append(glyph('caret-right',12));
  if(i===crumbs.length-1){const current=el('span',c.label);current.setAttribute('aria-current','page');nav.append(current);}
  else {const b=btn(c.label,c.action,'pa-crumb');nav.append(b);}
 }
 wrap.append(back,nav);parent.append(wrap);
}
export function renderDetailContext(parent,title,context,iconName){
 const wrap=el('div',null,'pa-detail-heading');const identity=el('div');
 identity.append(el('h2',title),el('p',context,'sub'));wrap.append(glyph(iconName,24),identity);parent.append(wrap);
}
export const metricTitle=kind=>({value:'Rendimiento económico',confirmed:'Citas confirmadas',cancelled:'Cancelaciones',occupancy:'Ocupación de hoy'}[kind]||'Detalle');
function heading(parent,title,context){const h=el('div',null,'pw-section-title');h.append(el('h2',title));if(context)h.append(el('p',context,'sub'));parent.append(h);}
function empty(parent,text){parent.append(el('p',text,'hcard sub pw-empty'));}
function smallMetric(label,value,detail='',primary=false){const e=el('div',null,'hcard pw-metric'+(primary?' pw-primary':''));e.append(el('span',label,'pw-metric-label'),el('strong',value,'pw-number'));if(detail)e.append(el('span',detail,'pw-context'));return e;}
function bar(p){const track=el('div',null,'pw-meter');const fill=el('span');fill.style.width=Math.max(0,Math.min(100,n(p)))+'%';track.append(fill);return track;}
function group(rows,key){const m=new Map();for(const r of rows){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return m;}
const pairs=r=>r.analysis?.pairs||[];
const branch=(r,id)=>r.locations.find(x=>x.id===id)?.name||'Sucursal';
export function periodCaption(report,period){const label={today:'Hoy',week:'Últimos 7 días',month:'Este mes',quarter:'Últimos 90 días',year:'Este año',custom:'Periodo personalizado'}[period]||'Periodo';return label+' · '+dateLabel(report.from)+' – '+dateLabel(report.to);}

/* Staff is tied to its branch. Matching service names across branches are grouped
   explicitly, not treated as the same database id. No customer-level data. */
export function dimensions(report,kind){
 const rows=pairs(report);if(!report.analysis){return (report.breakdown||[]).filter(x=>x.kind===kind).map(x=>({...x,key:x.business_id+':'+x.id,branches:[x.business_id],rows:[],confirmed:n(x.confirmed),label:x.label}));}
 const key=kind==='staff'?x=>x.business_id+':'+x.staff_id:x=>String(x.service_label||'Sin servicio').trim().toLocaleLowerCase('es-MX');
 return [...group(rows,key)].map(([k,items])=>({key:k,label:kind==='staff'?items[0].staff_label:items[0].service_label,branches:[...new Set(items.map(x=>x.business_id))],rows:items,...aggregate(items)}))
   .filter(x=>x.confirmed+x.cancelled+x.previous_count+x.previous_cancelled>0)
   .sort((a,b)=>b.confirmed-a.confirmed||a.label.localeCompare(b.label,'es-MX'));
}
function groupMetric(rows,k,field){return [...group(rows,k)].map(([label,items])=>({label,value:sum(items,field)}));}
function chart(parent,title,entries,format=num.format.bind(num),note='',onBranch){
 if(!entries.length)return;
 heading(parent,title,note);
 const card=el('div',null,'hcard pa-chart'),max=Math.max(1,...entries.map(x=>n(x.value)));
 for(const e of entries){
  const row=el(onBranch&&e.id?'button':'div',null,'pa-chart-row');row.append(el('span',e.label,'pa-chart-label'),bar(100*n(e.value)/max),el('strong',format(e.value),'pa-chart-value'));if(onBranch&&e.id){row.type='button';row.classList.add('pa-branch-rank');row.append(glyph('caret-right',14));row.setAttribute('aria-label','Ver estadísticas de '+e.label);row.onclick=()=>onBranch(e.id);}card.append(row);
 }
 parent.append(card);
}
function byDay(report,key){
 const span=Math.round((dateObj(report.to)-dateObj(report.from))/86400000)+1;
 if(span<2)return [];
 const size=span<=14?1:span<=56?7:30;
 const buckets=new Map();
 for(let i=0;i<span;i+=size){const start=startDate(report.from,i),end=startDate(report.from,Math.min(span-1,i+size-1));buckets.set(start,{start,end,value:0});}
 for(const r of report.analysis?.daily||[]){const i=Math.floor((dateObj(r.date)-dateObj(report.from))/86400000);const b=buckets.get(startDate(report.from,Math.floor(i/size)*size));if(b)b.value+=n(r[key]);}
 return [...buckets.values()].map(r=>({label:r.start===r.end?dateLabel(r.start):dateLabel(r.start)+' – '+dateLabel(r.end),value:r.value}));
}
function byWeekday(report,key){
 const values=Array(7).fill(0);
 for(const r of report.analysis?.daily||[])values[dateObj(r.date).getUTCDay()]+=n(r[key]);
 return [1,2,3,4,5,6,0].map(i=>({label:weekdays[i],value:values[i]}));
}
function byHour(report,key){
 return groupMetric(report.analysis?.hourly||[],r=>hourLabel(r.hour_of_day),key).sort((a,b)=>a.label.localeCompare(b.label));
}
function byBranch(report,key){return report.locations.map(r=>({id:r.id,label:r.name,value:n(r[key])})).sort((a,b)=>b.value-a.value);}
function byBranchCancels(report){return report.locations.filter(r=>n(r.confirmed)+n(r.cancelled)>0).map(r=>({id:r.id,label:r.name,value:pct(n(r.cancelled),n(r.confirmed)+n(r.cancelled))})).sort((a,b)=>b.value-a.value);}
function dimensionCard(report,period,kind,r,onDetail,field,total,context=''){
 const b=el('button',null,'pa-dim-row pa-entity-card'+(kind==='service'?' pa-service-card':''));b.type='button';
 b.onclick=()=>onDetail({kind,key:r.key,label:r.label});
 const identity=el('div',null,'pa-dim-identity');
 identity.append(el('strong',r.label||'Sin nombre'),el('span',r.branches.length===1?branch(report,r.branches[0]):r.branches.length+' sucursales · mismo nombre','pa-context'),el('span',periodCaption(report,period),'pa-context'));
 if(context)identity.append(el('span',context,'pa-context'));
 const measures=el('div',null,'pa-dim-values');
 const add=(value,label)=>{const cell=el('div');cell.append(el('strong',value),el('small',label));measures.append(cell);};
 const rate=pct(n(r.cancelled),n(r.confirmed)+n(r.cancelled));
 if(field==='cancelled'){add(num.format(n(r.cancelled)),'Canceladas');add(percent(rate),'Tasa individual');}
 else if(field==='value'){add(money(r.value),'Valor reservado');add(num.format(n(r.confirmed)),'Confirmadas');}
 else {add(num.format(n(r.confirmed)),'Confirmadas');if(field==='summary'&&report.finance)add(money(r.value),'Valor reservado');}
 const flex=el('div',null,'pa-dim-main');flex.append(identity,measures,glyph('caret-right',15));b.append(flex);
 const share=field==='cancelled'?rate:pct(field==='value'||(field==='summary'&&report.finance)?n(r.value):n(r.confirmed),total);
 if(field!=='summary'||kind==='service'){const row=el('div',null,'pa-share');row.append(bar(share),el('span',percent(share)+(field==='cancelled'?' de sus citas':' del total')));b.append(row);}
 return b;
}
function ranking(parent,report,period,kind,title,field,onDetail,rows=dimensions(report,kind),context=''){
 const chosen=rows.filter(r=>n(r[field])>0).sort((a,b)=>n(b[field])-n(a[field])||a.label.localeCompare(b.label,'es-MX'));
 if(!chosen.length)return;
 const total=sum(rows,field);heading(parent,title,field==='cancelled'?'Ordenadas por cantidad · tasa sobre sus citas confirmadas y canceladas':context||'Toca una ficha para consultar su detalle');
 const list=el('div',null,'pa-ranking');
 for(const r of chosen)list.append(dimensionCard(report,period,kind,r,onDetail,field,total,context?'Ver ficha completa en este ámbito':''));
 parent.append(list);
}
export function renderDimensionCards(parent,report,period,onDetail,kinds=['staff','service']){
 for(const [kind,label,name] of [['staff','Profesionales','users'],['service','Servicios','tag']]){
  if(!kinds.includes(kind))continue;
  const rows=dimensions(report,kind).filter(x=>n(x.confirmed)+n(x.cancelled)>0);
  const section=el('section',null,'hcard pa-dim-section'),toggle=el('button',null,'pa-dim-toggle'),list=el('div',null,'pa-dim-list');
  toggle.type='button';toggle.dataset.dimension=kind;toggle.setAttribute('aria-expanded','false');const title=el('div',null,'pa-dim-title');title.append(el('strong',label),el('span',rows.length?num.format(rows.length)+' con actividad':'Sin actividad','sub'));
  toggle.append(glyph(name,22),title,glyph('caret-down',18));list.hidden=true;toggle.onclick=()=>{list.hidden=!list.hidden;toggle.setAttribute('aria-expanded',String(!list.hidden));};
  const total=sum(report.locations,report.finance?'value':'confirmed');
  for(const r of rows)list.append(dimensionCard(report,period,kind,r,onDetail,'summary',total));
  if(!rows.length)list.append(el('p','Sin actividad en este periodo.','sub'));
  section.append(toggle,list);parent.append(section);
 }
}
export function renderMetricDetail(parent,report,period,kind,onDetail,onBranch){
 const finance=report.finance===true,confirmed=sum(report.locations,'confirmed'),cancelled=sum(report.locations,'cancelled'),value=sum(report.locations,'value'),previous=sum(report.locations,'previous_count'),previousValue=sum(report.locations,'previous_value');
 const analysis=report.analysis,periodText=periodCaption(report,period);
 const metrics=el('div',null,'pw-metrics');
 if(kind==='occupancy'){
  const av=report.locations.reduce((acc,r)=>acc+n(r.today_occupancy?.availableMinutes),0),rv=report.locations.reduce((acc,r)=>acc+n(r.today_occupancy?.reservedMinutes),0);
  renderDetailContext(parent,'Ocupación de hoy','Capacidad prevista según horarios y bloqueos vigentes','clock');
  metrics.append(smallMetric('Ocupación prevista',percent(pct(rv,av)),av?'Minutos reservados / disponibles':'Sin capacidad disponible',true),smallMetric('Citas de hoy',num.format(sum(report.locations,'today_confirmed'))),smallMetric('Por transcurrir',num.format(sum(report.locations,'today_upcoming'))));parent.append(metrics);
  chart(parent,'Ocupación por sucursal',report.locations.filter(r=>n(r.today_occupancy?.availableMinutes)>0).map(r=>({id:r.id,label:r.name,value:pct(n(r.today_occupancy?.reservedMinutes),n(r.today_occupancy?.availableMinutes))})),percent,'',onBranch);
  return;
 }else if(kind==='value'&&finance){
  renderDetailContext(parent,'Rendimiento económico',periodText,'coins');
  metrics.append(smallMetric('Valor de citas confirmadas',money(value),delta(value,previousValue),true),smallMetric('Ticket promedio reservado',confirmed?money(value/confirmed):'—'),smallMetric('Valor diario promedio',money(value/(Math.round((dateObj(report.to)-dateObj(report.from))/86400000)+1))));
  parent.append(metrics,el('p','Los valores corresponden a citas reservadas, no a ingresos cobrados.','pw-date'));
  if(analysis){chart(parent,'Evolución del valor reservado',byDay(report,'value'),money);chart(parent,'Valor por día de semana',byWeekday(report,'value'),money);}
  if(report.locations.length>1)chart(parent,'Valor por sucursal',byBranch(report,'value'),money,'',onBranch);
  ranking(parent,report,period,'staff','Profesionales por valor reservado','value',onDetail);ranking(parent,report,period,'service','Servicios por valor reservado','value',onDetail);
 }else if(kind==='cancelled'){
  renderDetailContext(parent,'Cancelaciones',periodText,'calendar-x');
  metrics.append(smallMetric('Citas canceladas',num.format(cancelled),percent(pct(cancelled,confirmed+cancelled))+' del total',true),smallMetric('Citas confirmadas',num.format(confirmed)));
  if(finance&&analysis)metrics.append(smallMetric('Valor de citas canceladas',money(sum(analysis.daily,'cancelled_value')),'No equivale a ingresos perdidos'));
  parent.append(metrics);
  if(analysis){
   const cancelsPrior=sum(analysis.pairs,'previous_cancelled');parent.append(el('p',delta(cancelled,cancelsPrior),'pw-date'));
   chart(parent,'Evolución de cancelaciones',byDay(report,'cancelled'));
   chart(parent,'Cancelaciones por día de semana',byWeekday(report,'cancelled'));
   chart(parent,'Cancelaciones por hora de inicio',byHour(report,'cancelled'));
   ranking(parent,report,period,'service','Servicios con más cancelaciones','cancelled',onDetail);
   ranking(parent,report,period,'staff','Profesionales · cancelaciones','cancelled',onDetail);
  }
  if(report.locations.length>1)chart(parent,'Tasa de cancelación por sucursal',byBranchCancels(report),percent,'Canceladas / (confirmadas + canceladas)',onBranch);
 }else{
  renderDetailContext(parent,'Citas confirmadas',periodText,'calendar-check');
  metrics.append(smallMetric('Citas confirmadas',num.format(confirmed),delta(confirmed,previous),true),smallMetric('Canceladas',num.format(cancelled)),smallMetric('Profesionales activos',num.format(sum(report.locations,'professionals'))));parent.append(metrics);
  if(analysis){chart(parent,'Evolución de citas',byDay(report,'confirmed'));chart(parent,'Demanda por día de semana',byWeekday(report,'confirmed'));chart(parent,'Demanda por hora de inicio',byHour(report,'confirmed'));}
  if(report.locations.length>1)chart(parent,'Citas por sucursal',byBranch(report,'confirmed'),undefined,'',onBranch);
  ranking(parent,report,period,'service','Servicios más reservados','confirmed',onDetail);
  ranking(parent,report,period,'staff','Profesionales con más citas','confirmed',onDetail);
 }
 if(!analysis)empty(parent,'El detalle histórico adicional no está disponible en este momento.');
}
export function renderEntityDetail(parent,report,period,detail,onDetail){
 const item=dimensions(report,detail.kind).find(x=>x.key===detail.key);
 if(!item){empty(parent,'No hay actividad de este elemento en el periodo seleccionado.');return;}
 const finance=report.finance===true;
 renderDetailContext(parent,item.label,(detail.kind==='staff'?'Profesional':'Servicio')+' · '+(item.branches.length===1?branch(report,item.branches[0]):item.branches.length+' sucursales')+' · '+periodCaption(report,period),detail.kind==='staff'?'users':'tag');
 const metrics=el('div',null,'pw-metrics');
 if(finance)metrics.append(smallMetric('Valor de citas confirmadas',money(item.value),report.analysis?delta(item.value,item.previous_value):'',true));
 metrics.append(smallMetric('Citas confirmadas',num.format(item.confirmed),report.analysis?delta(item.confirmed,item.previous_count):'',!finance));
 if(report.analysis)metrics.append(smallMetric('Canceladas',num.format(item.cancelled),percent(pct(item.cancelled,item.confirmed+item.cancelled))+' del total'));
 if(finance)metrics.append(smallMetric('Ticket promedio reservado',item.confirmed?money(item.value/item.confirmed):'—'));
 parent.append(metrics);
 if(!report.analysis){empty(parent,'El detalle ampliado no está disponible.');return;}
 if(finance)parent.append(el('p','Valor reservado, no ingresos cobrados.','pw-date'));
 const other=detail.kind==='staff'?'service':'staff';
 const related=dimensions({...report,analysis:{...report.analysis,pairs:item.rows}},other);
 ranking(parent,report,period,other,detail.kind==='staff'?'Servicios que atiende':'Profesionales que realizan el servicio','confirmed',onDetail,related,'Citas dentro de esta ficha · toca para ver la ficha completa');
 if(detail.kind==='service'){
  if(item.branches.length>1)chart(parent,'Rendimiento por sucursal',groupMetric(item.rows,r=>branch(report,r.business_id),finance?'value':'confirmed').sort((a,b)=>b.value-a.value),finance?money:num.format.bind(num));
  const total=sum(report.locations,finance?'value':'confirmed'),share=pct(finance?item.value:item.confirmed,total);
  parent.append(smallMetric('Participación en el total',percent(share),finance?'Del valor reservado':'De citas confirmadas'));
 }
 if(item.previous_count>0)chart(parent,'Comparación de citas',[{label:'Periodo anterior',value:item.previous_count},{label:'Periodo actual',value:item.confirmed}]);
}
export function renderInsights(parent,report,period){
 if(!report.analysis||report.locations.length!==1)return;
 const r=report.locations[0],a=report.analysis,confirmed=n(r.confirmed),cancelled=n(r.cancelled),total=confirmed+cancelled,items=[];
 const add=(icon,text)=>items.push({icon,text});
 if(report.finance&&n(r.previous_value)>0)add('trend-up','Valor reservado: '+delta(n(r.value),n(r.previous_value))+'.');
 else if(n(r.previous_count)>=5)add('chart-bar','Citas confirmadas: '+delta(confirmed,n(r.previous_count))+'.');
 if(total>=5)add('calendar-x',num.format(cancelled)+' de '+num.format(total)+' citas fueron canceladas ('+percent(pct(cancelled,total))+').');
 if(confirmed>=10){
  const day=byWeekday(report,'confirmed').sort((x,y)=>y.value-x.value)[0];if(day?.value>0)add('calendar-dots',day.label+' concentra '+num.format(day.value)+' citas confirmadas en el periodo.');
  const hrs=byHour(report,'confirmed').filter(x=>x.value>0).sort((x,y)=>y.value-x.value);if(hrs.length>=2){add('clock','La hora de inicio con más citas registradas es '+hrs[0].label+' ('+num.format(hrs[0].value)+').');const low=hrs.at(-1);if(low.value<hrs[0].value)add('clock','Entre las horas con citas, '+low.label+' registra menos demanda ('+num.format(low.value)+'). Revisa si hay disponibilidad para una promoción.');}
  const services=dimensions(report,'service').filter(x=>x.confirmed>0),staff=dimensions(report,'staff').filter(x=>x.confirmed>0);
  if(services.length>1)add('tag',services[0].label+' es el servicio con más citas confirmadas ('+num.format(services[0].confirmed)+').');
  if(staff.length>1)add('users',staff[0].label+' registra '+num.format(staff[0].confirmed)+' citas confirmadas, la cifra más alta de la sucursal.');
 }
 if(cancelled>=3){const day=byWeekday(report,'cancelled').sort((x,y)=>y.value-x.value)[0];if(day?.value>0)add('warning-circle',day.label+' concentra '+num.format(day.value)+' cancelaciones del periodo.');}
 if(!items.length)return;
 heading(parent,'Hallazgos de la sucursal',periodCaption(report,period));const card=el('div',null,'hcard pa-insights');
 for(const i of items.slice(0,8)){const row=el('div',null,'pa-insight');row.append(glyph(i.icon,19),el('p',i.text));card.append(row);}parent.append(card);
}
