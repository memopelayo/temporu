import {runButtonAction} from '../booking-feedback.js?v=11045699ca';
import {createAgendaNotifications,notificationButton} from '../agenda-notifications.js?v=20261230f5';
// The notification feed excludes activity by the signed-in actor on the server.
import {applyProUI,applyProBrandLabel} from './pro-ui.js?v=ecd1a0a3a3';
import {mountProAccess} from './pro-access.js?v=c9984f47b5';
import {mountProLocations} from './pro-locations.js?v=c52fbcbdbf';
import {ic,ICONS} from '../icons.js?v=9435651878';
import {renderDimensionCards,renderMetricDetail,renderEntityDetail,renderInsights,renderDetailNav,renderDetailContext,metricTitle} from './pro-analysis-ui.js?v=ce239ef4e2';
import {mountProAlertCenter,alertPendingCount} from './pro-alerts-ui.js?v=ed39e22cb3';

// Pro uses the existing Temporu shell, buttons, type and icon masks. New glyphs
// are distinct outlines for the two global roles, not changes to Solo/Team.
const glyphs={
 'pro-building':'<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1M10 21v-3h4v3M2 21h20"/>',
 'pro-network':'<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/><path d="M12 7v5M5 16v-4h14v4"/>',
 'pro-pie':'<path d="M11 3a9 9 0 1 0 10 10H11zM14 2v8h8a8 8 0 0 0-8-8z"/>',
 'pro-inbox':'<path d="M3 13l3-9h12l3 9v7H3zM3 13h5l2 3h4l2-3h5"/>',
 'pro-briefcase':'<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M8 7V4h8v3M2 13h20M10 12v3h4v-3"/>',
 'pro-operational':'<path d="M3 3v18h18M7 17v-4m5 4V8m5 9v-6M6 9l6-5 5 3 4-4"/>',
 'pro-alert':'<path d="M18 9a6 6 0 0 0-12 0c0 5-2 6-2 7h16c0-1-2-2-2-7M10 19a2 2 0 0 0 4 0M3 8a8 8 0 0 1 2-5m14 0a8 8 0 0 1 2 5"/>',
 'pro-team':'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2.5"/><path d="M5 17c0-4 8-4 8 0m2-7h3m-3 4h3"/>'
};
for(const [key,paths] of Object.entries(glyphs)){
 ICONS[key]='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>');
}
const number=new Intl.NumberFormat('es-MX');
const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0});
const decimal=new Intl.NumberFormat('es-MX',{maximumFractionDigits:1});
const dateFormat=new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const monthFormat=new Intl.DateTimeFormat('es-MX',{month:'short',year:'2-digit',timeZone:'UTC'});
const n=v=>Number(v)||0;
const sum=(rows,key)=>rows.reduce((a,r)=>a+n(r[key]),0);
const pct=(a,b)=>b>0?100*a/b:null;
const percent=v=>v===null?'—':decimal.format(v)+'%';
const change=(a,b)=>b>0?100*(a-b)/b:null;
const delta=v=>v===null?'Sin base de comparación':(v>0?'+':'')+percent(v)+' vs. periodo anterior';
const cancelRate=(confirmed,cancelled)=>pct(cancelled,confirmed+cancelled);
const dateText=d=>dateFormat.format(new Date(d+'T12:00:00Z'));
function dateNow(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>parts.find(x=>x.type===k).value).join('-');}
function offset(date,days){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function range(period){const end=dateNow();return [{today:end,week:offset(end,-6),month:end.slice(0,7)+'-01',quarter:offset(end,-89),year:end.slice(0,4)+'-01-01'}[period],end];}
function occupancy(rows){const available=rows.reduce((a,r)=>a+n(r.today_occupancy?.availableMinutes),0);const reserved=rows.reduce((a,r)=>a+n(r.today_occupancy?.reservedMinutes),0);return pct(reserved,available);}
function node(tag,content,cls){const e=document.createElement(tag);if(content!==undefined&&content!==null)e.textContent=content;if(cls)e.className=cls;return e;}
function icon(name,size=22){const span=node('span');span.innerHTML=ic(name,size);return span.firstElementChild;}
function action(label,fn,cls='btn outline',glyph){const b=node('button',null,cls);b.type='button';if(glyph)b.append(icon(glyph,18));b.append(node('span',label));b.onclick=e=>runButtonAction(b,fn,e);return b;}
function link(label,href,glyph){const a=node('a',null,'btn outline sm');a.href=href;if(glyph)a.append(icon(glyph,18));a.append(node('span',label));return a;}
function metric(label,value,small,glyph,primary=false,tone=''){const card=node('div',null,'hcard pw-metric'+(primary?' pw-primary':''));
 const row=node('div',null,'pw-metric-label');if(glyph)row.append(icon(glyph,18));row.append(node('span',label));card.append(row,node('strong',value,'pw-number'));
 if(small)card.append(node('span',small,'pw-context'+(tone?' '+tone:'')));return card;}
function rowHeading(parent,title,sub){const heading=node('div',null,'pw-section-title');heading.append(node('h2',title));if(sub)heading.append(node('p',sub,'sub'));parent.append(heading);}
function meter(v,label){const track=node('div',null,'pw-meter');const val=Math.max(0,Math.min(100,n(v)));track.setAttribute('role','meter');track.setAttribute('aria-label',label);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(val));const fill=node('span');fill.style.width=val+'%';track.append(fill);return track;}
function empty(parent,message){parent.append(node('p',message,'hcard sub pw-empty'));}
function listRow(title,detail,glyph,fn){const b=node('button',null,'pw-list-row');b.type='button';b.onclick=e=>runButtonAction(b,fn,e);const label=node('div',null,'pw-list-label');label.append(node('strong',title),node('span',detail,'sub'));b.append(icon(glyph),label,icon('caret-right',17));return b;}
const ownerTabs=[['locations','Sucursales','pro-building'],['statistics','Estadísticas','pro-pie'],['alerts','Alertas','pro-inbox'],['company','Mi empresa','pro-briefcase']];
const managerTabs=[['locations','Sucursales','pro-network'],['statistics','Estadísticas','pro-operational'],['alerts','Alertas','pro-alert'],['team','Equipo','pro-team'],['management','Gestión','sliders-horizontal']];
function scopedLink(brand,row,owner,screen){
 const u=new URL('/app/',location.origin);
 if(owner){u.searchParams.set('n',row.slug);u.searchParams.set('proBranch','1');u.searchParams.set('proReturn',brand);if(screen)u.searchParams.set('proScreen',screen);}
 else {u.searchParams.set('pro',brand);u.searchParams.set('proLocal',row.local_id);if(screen)u.searchParams.set('proPanel',screen);}
 return u.pathname+u.search;
}
function csvCell(v){let s=String(v??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
function download(report){const names=new Map(report.locations.map(r=>[r.id,r.name]));const rows=[['Sección','Sucursal','Periodo o elemento','Citas confirmadas','Canceladas',...(report.finance?['Valor MXN']:[])]];
 const add=(kind,name,label,count,cancel,value)=>rows.push([kind,name,label,count,cancel,...(report.finance?[value]:[])]);
 for(const r of report.locations)add('Resumen',r.name,report.from+' – '+report.to,r.confirmed,r.cancelled,r.value);
 for(const r of report.trend)add('Mes',names.get(r.business_id),r.period_month,r.confirmed,'',r.value);
 for(const r of report.breakdown)add(r.kind==='staff'?'Profesional':'Servicio',names.get(r.business_id),r.label,r.confirmed,'',r.value);
 const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=node('a');a.href=url;a.download='Temporu-Pro-'+report.from+'-'+report.to+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function mountProWorkspace(root,data,inputScope){
 const member=inputScope.find(r=>r.role_name==='owner')||inputScope.find(r=>r.role_name==='general_manager');
 if(!member)return;
 const brand=member.brand_id,owner=member.role_name==='owner';
 const scope=inputScope.filter(r=>r.brand_id===brand&&r.role_name===member.role_name);
 const allowed=k=>scope.some(r=>(r.permissions||[]).includes(k));
 const rowAllowed=(r,k)=>owner||(r.permissions||[]).includes(k);
 const tabs=owner?ownerTabs:managerTabs;
 const requested=new URL(location.href).searchParams.get('proTab');
 let absenceFocus=null;
 let tab=tabs.some(x=>x[0]===requested)?requested:owner?'statistics':'locations';
 let local=null,period=owner?'month':'week',custom=range(period),subpage=null,seq=0,lastReport=null,lastQuery='',reuseReport=false,alertRows=null,alertRequest=null,alertsLoadedAt=0,parents=[],restore=null;
 const alertView={};
 const shell=node('div',null,'pro-workspace '+(owner?'pw-owner':'pw-manager'));
 applyProUI(shell);document.body.classList.remove('pro-role-owner','pro-role-manager');document.body.classList.add('pro-global',owner?'pro-role-owner':'pro-role-manager');
 const brandbar=document.querySelector('.brandbar');
 if(owner&&brandbar){const original=brandbar.querySelector('img:not(.pw-brand-symbol):not(.pw-brand-wordmark)');if(original){const wrap=node('span',null,'pw-brand-logo');const symbol=original.cloneNode(true),wordmark=original.cloneNode(true);symbol.className='pw-brand-symbol';symbol.alt='';symbol.setAttribute('aria-hidden','true');symbol.removeAttribute('data-testid');wordmark.className='pw-brand-wordmark';original.replaceWith(wrap);wrap.append(symbol,wordmark);}}
 applyProBrandLabel();
 root.replaceChildren(shell);document.title=(member.brand_name||'Temporu')+' · Temporu Pro';
 const page=node('main',null,'scroll pad-nav pw-page'),header=node('header',null,'topbar pw-header'),identity=node('div',null,'who'),heading=node('h1'),subtitle=node('small',(member.brand_name||'Temporu')+' · '+(owner?'Dueño':'Gerente general'));
 identity.append(heading,subtitle);const bellWrap=node('div');bellWrap.innerHTML=notificationButton();const bell=bellWrap.firstElementChild;header.append(identity,bell);const pad=node('div',null,'pad pw-content');page.append(header,pad);
 const nav=node('nav',null,'ownernav pw-nav');nav.setAttribute('aria-label','Navegación Temporu Pro');nav.style.gridTemplateColumns='repeat('+tabs.length+',minmax(0,1fr))';shell.append(page,nav);
 const navItems=new Map();
 for(const [id,label,glyph] of tabs){const b=action(label,()=>navigate(id),'',glyph);b.dataset.proNav=id;navItems.set(id,b);nav.append(b);}
 const notifications=createAgendaNotifications({data:{team:{notificationFeed:data.proNotificationFeed?()=>data.proNotificationFeed(brand):undefined,notificationAck:(_,ids)=>data.proNotificationAck(brand,ids)}},bid:brand,root:shell,global:true,canRead:()=>shell.isConnected,onAlert:(id,kind)=>{if(kind==='absence'){absenceFocus=id;alertView.selected=null;}else alertView.selected=id;navigate('alerts');}});
 bell.onclick=()=>notifications.show();
 function updateBadge(list){const b=navItems.get('alerts');b.querySelector('.pw-alert-badge')?.remove();const count=alertPendingCount(list);if(count){const badge=node('span',count>99?'99+':String(count),'pw-alert-badge');badge.setAttribute('aria-label',count+' alertas pendientes');b.append(badge);}}
 function loadAlerts(fresh=false){if(alertRequest)return alertRequest;if(!fresh&&alertRows)return Promise.resolve(alertRows);alertRequest=data.proAlertList(brand).then(list=>{alertRows=list;alertsLoadedAt=Date.now();if(shell.isConnected){updateBadge(list);void notifications.refresh();}return list;}).finally(()=>{alertRequest=null;});return alertRequest;}
 if(allowed('statistics')&&data.proAlertList)loadAlerts().catch(()=>{void notifications.refresh();});else void notifications.refresh();
 const noticeTimer=setInterval(()=>{if(!shell.isConnected){clearInterval(noticeTimer);return;}if(document.visibilityState!=='visible'||document.getElementById('sheetbg')?.hidden===false)return;if(allowed('statistics')&&data.proAlertList&&Date.now()-alertsLoadedAt>120000)loadAlerts(true).catch(()=>{void notifications.refresh();});else void notifications.refresh();},45000);
 function snapshot(){return {tab,local,period,custom:[...custom],subpage,scroll:window.scrollY||0,pageScroll:page.scrollTop,open:[...pad.querySelectorAll('.pa-dim-toggle[aria-expanded="true"]')].map(b=>b.dataset.dimension)};}
 function titleOf(state){const d=state.subpage;if(state.tab==='statistics'){
  if(d?.metric)return metricTitle(d.metric);if(d?.kind)return d.label||(d.kind==='staff'?'Profesional':'Servicio');if(d==='reports')return 'Reportes y descargas';
  return state.local?scope.find(x=>x.local_id===state.local)?.local_name||'Sucursal':'Estadísticas';
 }return ({account:'Mi cuenta',access:'Administradores y permisos',configure:'Configurar sucursales',personnel:'Personal'})[d]||tabs.find(x=>x[0]===state.tab)?.[1]||'Temporu Pro';}
 function move(next,detail=null,{drill=false,branch=local,newPeriod=period}={}){
  const previous=snapshot();let trail=drill?[...parents,previous]:[];
  if(next!=='statistics'&&detail&&previous.tab!==next)trail.push({...previous,tab:next,subpage:null,scroll:0,pageScroll:0,open:[]});
  // A branch selected by a filter also has an explicit all-branches parent.
  if(next==='statistics'&&branch&&!trail.some(x=>x.tab==='statistics'&&!x.local&&!x.subpage))trail.push({...previous,tab:'statistics',local:null,period:newPeriod,subpage:null,scroll:0,pageScroll:0,open:[]});
  if(next==='statistics'&&detail&&!trail.some(x=>x.tab==='statistics'&&x.local===branch&&!x.subpage))trail.push({...previous,tab:'statistics',local:branch,period:newPeriod,subpage:null,scroll:0,pageScroll:0,open:[]});
  // Avoid cyclic paths between professional and service details.
  const repeat=trail.findIndex(x=>x.tab===next&&x.local===branch&&x.period===newPeriod&&detail?.kind&&x.subpage?.kind===detail.kind&&x.subpage?.key===detail.key);
  if(repeat>=0){goBack(repeat,trail);return;}
  parents=trail;reuseReport=tab==='statistics'&&next==='statistics';tab=next;local=branch;period=newPeriod;subpage=detail;restore=null;refresh();
 }
 function refresh(){const u=new URL(location.href);u.searchParams.set('proTab',tab);history.replaceState(null,'',u.pathname+u.search+u.hash);window.scrollTo(0,0);page.scrollTop=0;render();}
 function navigate(next,detail=null){move(next,detail,{drill:detail!==null});}
 function goBack(index,trail=parents){const target=trail[index];if(!target)return;reuseReport=tab==='statistics'&&target.tab==='statistics';parents=trail.slice(0,index);({tab,local,period,custom,subpage}=target);restore=target;refresh();}
 function restorePosition(){if(!restore)return;const target=restore;restore=null;for(const b of pad.querySelectorAll('.pa-dim-toggle'))if(target.open.includes(b.dataset.dimension)&&b.getAttribute('aria-expanded')==='false')b.click();requestAnimationFrame(()=>{if(tab===target.tab&&local===target.local&&subpage===target.subpage){window.scrollTo(0,target.scroll);page.scrollTop=target.pageScroll;}});}
 function breadcrumbs(){if(!parents.length)return;const crumbs=[...parents.map((x,i)=>({label:titleOf(x),action:()=>goBack(i)})),{label:titleOf(snapshot())}];renderDetailNav(pad,crumbs,()=>goBack(parents.length-1));}
 function resetFilters(){parents=local?[{...snapshot(),local:null,subpage:null,scroll:0,pageScroll:0,open:[]}]:[];subpage=null;restore=null;reuseReport=false;render();}
 function updateNav(){for(const [id,b] of navItems){b.classList.toggle('on',id===tab);if(id===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}}
 function query(kind){const dates=kind==='locations'||kind==='alerts'&&!owner?range('today'):kind==='alerts'?range('month'):period==='custom'?custom:range(period);return {p_brand:brand,p_local:kind==='locations'||kind==='alerts'||kind==='team'?null:local,p_from:dates[0],p_to:dates[1],p_export:false};}
 function account(){rowHeading(pad,'Mi cuenta');pad.append(action('Cerrar sesión',async()=>{try{await data.signOut();location.reload();}catch(e){empty(pad,e.message||'No se pudo cerrar sesión.');}},'btn outline','arrow-square-out'));}
 function branchActions(parent,r,kind='all'){
  if(!r)return;
  const actions=node('div',null,'pw-branch-actions');
  if((kind==='all'||kind==='agenda')&&rowAllowed(r,'appointments'))actions.append(link('Gestionar sucursal',scopedLink(brand,r,owner),'calendar-dots'));
  if((kind==='all'||kind==='team')&&rowAllowed(r,'staff'))actions.append(link('Profesionales',scopedLink(brand,r,owner,'equipo'),'users'));
  if((kind==='all'||kind==='management')&&rowAllowed(r,'staff'))actions.append(link('Horarios',scopedLink(brand,r,owner,'bloqueos'),'clock'));
  if((kind==='all'||kind==='management')&&rowAllowed(r,'catalog'))actions.append(link('Servicios',scopedLink(brand,r,owner,'servicios'),'tag'));
  if(owner&&kind==='all')actions.append(link('Configuración local',scopedLink(brand,r,true,'ajustes'),'sliders-horizontal'));
  if(actions.childNodes.length)parent.append(actions);
 }
 function scopeList(parent,kind){for(const r of scope){const card=node('div',null,'hcard pw-branch-card');card.append(node('h3',r.local_name||'Sucursal'));branchActions(card,r,kind);if(card.childNodes.length>1||kind==='all')parent.append(card);}}
 function detailMenu(items){const card=node('div',null,'hcard pw-list');for(const item of items)card.append(listRow(...item));pad.append(card);}
 function company(){if(subpage==='account'){account();return;}
  if(subpage==='access'){rowHeading(pad,'Administradores y permisos');const box=node('section');pad.append(box);mountProAccess(box,data,brand);return;}
  if(subpage==='configure'){const box=node('section');pad.append(box);mountProLocations(box,data,member.local_id);return;}
  if(subpage==='personnel'){rowHeading(pad,'Personal por sucursal');scopeList(pad,'team');return;}
  detailMenu([['Administradores y permisos','Gerente general y administradores de sucursal','lock',()=>navigate('company','access')],['Personal','Profesionales de cada sucursal','users-three',()=>navigate('company','personnel')],['Configurar sucursales','Altas, ligas públicas y capacidad contratada','pro-building',()=>navigate('company','configure')],['Ayuda','Reportar un problema','info',()=>window.TemporuMonitor?.open('pro')],['Mi cuenta','Sesión y acceso','user',()=>navigate('company','account')]]);
 }
 function management(){if(subpage==='account'){account();return;}rowHeading(pad,'Gestión por sucursal');if(!allowed('staff')&&!allowed('catalog'))empty(pad,'No tienes permisos para gestionar horarios o servicios.');else scopeList(pad,'management');detailMenu([['Ayuda','Reportar un problema','info',()=>window.TemporuMonitor?.open('pro')],['Mi cuenta','Sesión y acceso','user',()=>navigate('management','account')]]);}
 function filterBar(){
  const filters=node('div',null,'pw-filters');
  const branch=node('select');branch.setAttribute('aria-label','Sucursal');const all=node('option','Todas las sucursales');all.value='';branch.append(all);
  for(const r of scope){const opt=node('option',r.local_name||'Sucursal');opt.value=r.local_id;branch.append(opt);}branch.value=local||'';
  branch.onchange=()=>{local=branch.value||null;resetFilters();};
  const select=node('select');select.setAttribute('aria-label','Periodo');
  for(const [id,name] of [['today','Hoy'],['week','Últimos 7 días'],['month','Este mes'],['quarter','Últimos 90 días'],['year','Este año'],['custom','Personalizado']]){const opt=node('option',name);opt.value=id;select.append(opt);}select.value=period;select.onchange=()=>{period=select.value;resetFilters();};filters.append(branch,select);pad.append(filters);
  if(period==='custom'){const fields=node('div',null,'pro-dates');const a=node('input'),b=node('input');a.type=b.type='date';a.value=custom[0];b.value=custom[1];a.setAttribute('aria-label','Desde');b.setAttribute('aria-label','Hasta');fields.append(a,b,action('Aplicar',()=>{custom=[a.value,b.value];resetFilters();}));pad.append(fields);}
 }
 function showBranch(r){move('statistics',null,{drill:true,branch:r.id,newPeriod:tab==='statistics'?period:owner?'month':'today'});}
 function comparisons(parent,report,operational=false){
  const rows=report.locations;const finance=owner&&report.finance;const key=finance?'value':'confirmed';const total=sum(rows,key);
  rowHeading(parent,operational?'Ocupación por sucursal':'Desempeño por sucursal',operational?'Capacidad reservada hoy':finance?'Participación en el valor total':'Participación en citas confirmadas');
  if(!rows.length){empty(parent,'No hay sucursales disponibles.');return;}
  const card=node('div',null,'hcard pw-compare');
  const sorted=[...rows].sort((a,b)=>operational?n(occupancy([b]))-n(occupancy([a])):n(b[key])-n(a[key]));
  for(const r of sorted){const percentValue=operational?occupancy([r]):pct(n(r[key]),total);const prev=change(n(r[key]),n(r[finance?'previous_value':'previous_count']));
   const b=node('button',null,'pw-compare-row');b.type='button';b.onclick=()=>showBranch(r);const top=node('div',null,'pw-line');top.append(node('strong',r.name),node('strong',operational?percent(percentValue):finance?money.format(n(r.value)):number.format(n(r.confirmed))),icon('caret-right',16));b.append(top);
   const bottom=node('div',null,'pw-line pw-barline');bottom.append(meter(percentValue,r.name),node('span',operational?(percentValue===null?'Sin capacidad':number.format(n(r.today_confirmed))+' citas'):percent(percentValue),'pw-share'));b.append(bottom);
   if(!operational)b.append(node('span',delta(prev),'pw-context '+(prev===null?'':prev<0?'pw-negative':'pw-positive')));
   card.append(b);
  }parent.append(card);
 }
 function tappable(card,kind){const b=node('button',null,card.className+' pw-metric-link');b.type='button';b.append(...card.childNodes);b.querySelector('.pw-metric-label')?.append(icon('caret-right',16));b.onclick=()=>{move('statistics',{metric:kind},{drill:true,branch:tab==='locations'?null:local,newPeriod:tab==='locations'?'today':period});};return b;}
 function stats(report,q){
  const rows=report.locations;const confirmed=sum(rows,'confirmed'),cancelled=sum(rows,'cancelled'),value=sum(rows,'value'),finance=owner&&report.finance;const prior=sum(rows,finance?'previous_value':'previous_count');const variation=change(finance?value:confirmed,prior);
  const metrics=node('div',null,'pw-metrics');
  metrics.append(tappable(metric(finance?'Valor de citas confirmadas':'Citas confirmadas',finance?money.format(value):number.format(confirmed),delta(variation),finance?'coins':'calendar-check',true,variation===null?'':variation<0?'pw-negative':'pw-positive'),finance?'value':'confirmed'));
  if(finance)metrics.append(tappable(metric('Citas confirmadas',number.format(confirmed),null,'calendar-check'),'confirmed'));
  else metrics.append(metric('Profesionales activos',number.format(sum(rows,'professionals')),null,'users'));
  metrics.append(tappable(metric('Cancelaciones',number.format(cancelled),cancelRate(confirmed,cancelled)===null?'Sin citas en el periodo':percent(cancelRate(confirmed,cancelled))+' del total','calendar-x',false,'pw-negative'),'cancelled'));
  pad.append(metrics,node('p',dateText(report.from)+' – '+dateText(report.to)+(finance?' · Valor reservado, no cobrado':''),'pw-date'));
  if(!owner&&report.finance){const previous=sum(rows,'previous_value');pad.append(tappable(metric('Valor de citas confirmadas',money.format(value),delta(change(value,previous))+' · No cobrado','coins'),'value'));}
  if(finance)pad.append(node('p','Ticket promedio reservado: '+(confirmed?money.format(value/confirmed):'—')+' · '+number.format(sum(rows,'professionals'))+' profesionales activos','pw-date'));
  if(!local)comparisons(pad,report);
  if(local){const r=scope.find(x=>x.local_id===local);if(r){renderInsights(pad,report,period);rowHeading(pad,'Operación de la sucursal');branchActions(pad,r);}}
  const months=new Map();for(const r of report.trend||[]){const key=r.period_month.slice(0,7);months.set(key,(months.get(key)||0)+n(finance?r.value:r.confirmed));}
  // Only a genuine multi-period report can communicate a trend.
  if(months.size>1){rowHeading(pad,'Evolución mensual',finance?'Valor de citas confirmadas':'Citas confirmadas');const card=node('div',null,'hcard pw-trend');const max=Math.max(1,...months.values());for(const [key,v] of [...months].sort()){const line=node('div',null,'pw-trend-line');line.append(node('span',monthFormat.format(new Date(key+'-01T12:00:00Z'))),meter(100*v/max,key),node('strong',finance?money.format(v):number.format(v)));card.append(line);}pad.append(card);}
  renderDimensionCards(pad,report,period,detail=>navigate('statistics',detail));
  if(report.export)pad.append(action('Reportes y descargas',()=>navigate('statistics','reports'),'btn outline','note-pencil'));
 }
 function locations(report){
  const rows=report?.locations||[];if(report&&!owner){const oc=occupancy(rows);const metrics=node('div',null,'pw-metrics');metrics.append(tappable(metric('Ocupación prevista hoy',percent(oc),oc===null?'Sin capacidad disponible':number.format(rows.length)+' sucursales','clock',true),'occupancy'),tappable(metric('Citas confirmadas',number.format(sum(rows,'today_confirmed')),number.format(sum(rows,'today_upcoming'))+' por transcurrir','calendar-check'),'confirmed'),tappable(metric('Cancelaciones',number.format(sum(rows,'today_cancelled')),percent(cancelRate(sum(rows,'today_confirmed'),sum(rows,'today_cancelled')))+' del total','calendar-x'),'cancelled'));pad.append(metrics);}
  rowHeading(pad,'Tus sucursales',scope.length+' sucursales a las que tienes acceso');
  for(const r of scope){const reportRow=rows.find(x=>x.id===r.local_id);const card=node('div',null,'hcard pw-branch-card');card.append(node('h3',r.local_name||'Sucursal'));
   if(reportRow){const oc=occupancy([reportRow]);const line=node('div',null,'pw-line');line.append(node('span','Ocupación de hoy'),node('strong',percent(oc)));card.append(line,meter(oc,(r.local_name||'Sucursal')+' ocupación'),node('p',number.format(n(reportRow.today_confirmed))+' confirmadas · '+number.format(n(reportRow.today_cancelled))+' canceladas','sub'));card.append(action('Ver estadísticas',()=>showBranch(reportRow),'btn outline sm','chart-bar'));}
   branchActions(card,r,'agenda');pad.append(card);}
  if(owner)pad.append(action('Configurar sucursales',()=>navigate('company','configure'),'btn outline','sliders-horizontal'));
 }
 function alerts(report){const rows=report.locations;rowHeading(pad,owner?'Alertas del negocio':'Alertas de hoy','Indicadores calculados con citas y capacidad; no son notificaciones enviadas.');
  let count=0;for(const r of rows){if(owner){const v=change(n(report.finance?r.value:r.confirmed),n(report.finance?r.previous_value:r.previous_count));if(v!==null&&v<0){count++;const card=node('div',null,'hcard pw-alert');card.append(icon('trend-down'),node('div',r.name+' · '+delta(v)+(report.finance?' en valor reservado':' en citas'),'pw-alert-text'),action('Ver detalle',()=>showBranch(r),'btn ghost sm','caret-right'));pad.append(card);}}if(n(owner?r.cancelled:r.today_cancelled)>0){count++;const card=node('div',null,'hcard pw-alert');card.append(icon('calendar-x'),node('div',r.name+' · '+number.format(n(owner?r.cancelled:r.today_cancelled))+' canceladas '+(owner?'este mes':'hoy')+' ('+percent(cancelRate(n(owner?r.confirmed:r.today_confirmed),n(owner?r.cancelled:r.today_cancelled)))+')','pw-alert-text'),action('Ver detalle',()=>showBranch(r),'btn ghost sm','caret-right'));pad.append(card);}
   const oc=occupancy([r]);if(oc!==null&&oc>=100){count++;const card=node('div',null,'hcard pw-alert');card.append(icon('clock'),node('div',r.name+' · Capacidad reservada al '+percent(oc),'pw-alert-text'),action('Ver detalle',()=>showBranch(r),'btn ghost sm','caret-right'));pad.append(card);}}
  if(!count)empty(pad,'No hay alertas de rendimiento disponibles para este periodo.');
 }
 function team(report){rowHeading(pad,'Equipo por sucursal');if(report)pad.append(metric('Profesionales activos',number.format(sum(report.locations,'professionals')),null,'users-three'));if(allowed('staff')&&!report)scopeList(pad,'team');else if(!report&&!allowed('staff'))empty(pad,'No tienes permisos para consultar el equipo.');if(report){for(const r of report.locations){const card=node('div',null,'hcard pw-branch-card');card.append(node('h3',r.name),node('p',number.format(n(r.professionals))+' profesionales activos','sub'));branchActions(card,scope.find(x=>x.local_id===r.id),'team');pad.append(card);}renderDimensionCards(pad,report,period,detail=>move('statistics',detail,{drill:true,branch:null}),['staff']);}}
 async function render(){
  const request=++seq;updateNav();heading.textContent=tab==='statistics'?(local?'Estadísticas de sucursal':subpage?'Estadísticas':owner?'Resumen ejecutivo':'Rendimiento operativo'):tabs.find(x=>x[0]===tab)?.[1]||'Temporu Pro';pad.replaceChildren();shell.classList.toggle('pw-branch-view',tab==='statistics'&&!!local);shell.classList.toggle('pw-detail-view',!!subpage);breadcrumbs();
  if(tab==='company'){company();restorePosition();return;}if(tab==='management'){management();restorePosition();return;}
  if(tab==='statistics'){filterBar();if(local&&!subpage)renderDetailContext(pad,scope.find(x=>x.local_id===local)?.local_name||'Sucursal','Detalle de sucursal · '+(owner?'Vista del dueño':'Vista del gerente general'),owner?'pro-building':'pro-network');}
  if(!allowed('statistics')&&tab!=='alerts'){if(tab==='locations')locations(null);else if(tab==='team')team(null);else empty(pad,'No tienes autorización para consultar estadísticas.');return;}
  if(tab==='alerts'&&data.proAlertList){
    const status=node('p','Cargando alertas…','pw-date');status.setAttribute('role','status');pad.append(status);
    try{
      const [list,absenceRows]=await Promise.all([allowed('statistics')?loadAlerts(alertRows!==null&&Date.now()-alertsLoadedAt>60000):Promise.resolve([]),data.proAbsenceOverview?data.proAbsenceOverview(brand):Promise.resolve([])]);
      if(request!==seq||!shell.isConnected)return;status.remove();
      if(absenceRows.length){const section=node('section',null,'pw-absence-section');section.append(node('h2','Ausencias de profesionales','pw-absence-title'));
       for(const a of absenceRows){const card=node('div',null,'hcard pw-absence-card'+(absenceFocus===a.id?' focused':''));const title=node('div',null,'pw-alert-top');title.append(node('strong',a.staff_name+' · '+a.local_name),node('span',a.closed?'Finalizada':a.urgent>0?'Urgente':'En seguimiento','pw-date'));card.append(title,node('p',a.done+' de '+a.total+' citas finalizadas','sub'));const meterBar=meter(a.total?100*a.done/a.total:100,'Citas finalizadas');card.append(meterBar);const row=scope.find(r=>r.local_id===a.local_id);if(row&&rowAllowed(row,'appointments'))card.append(link('Gestionar ausencia',scopedLink(brand,row,owner)+'&absenceCase='+encodeURIComponent(a.id),'calendar-x'));section.append(card);}
       pad.append(section);if(absenceFocus){const focused=section.querySelector('.focused');requestAnimationFrame(()=>focused?.scrollIntoView({block:'nearest'}));absenceFocus=null;}}
      if(!allowed('statistics')){if(!absenceRows.length)empty(pad,'Sin ausencias en seguimiento.');return;}
      mountProAlertCenter(pad,{alerts:list,scope,owner,data,brand,onUpdate:next=>{alertRows=next;alertsLoadedAt=Date.now();updateBadge(next);void notifications.refresh();},view:alertView,onDetail:a=>{move('statistics',{metric:['value_drop','value_growth'].includes(a.rule)?'value':a.rule==='cancel_rate'?'cancelled':['capacity','low_capacity'].includes(a.rule)?'occupancy':'confirmed'},{drill:true,branch:a.local_id,newPeriod:['capacity','low_capacity'].includes(a.rule)?'today':'month'});}});restorePosition();
    }catch(e){if(request!==seq||!shell.isConnected)return;status.textContent=e.message||'No se pudieron consultar alertas.';pad.append(action('Reintentar',render),action('Reportar un problema',()=>window.TemporuMonitor?.open('pro')));}
    return;
  }
  const q=query(tab);if(!q.p_from||!q.p_to||q.p_to<q.p_from||q.p_from<'1901-01-01'||q.p_to>'9998-12-31'||(new Date(q.p_to)-new Date(q.p_from))/86400000>365){empty(pad,'Elige un periodo válido de hasta 366 días.');return;}
  const status=node('p','Cargando…','pw-date');status.setAttribute('role','status');pad.append(status);
  try{const key=JSON.stringify(q);const cached=tab==='statistics'&&reuseReport&&key===lastQuery&&lastReport;reuseReport=false;
   const report=cached||await (['statistics','team'].includes(tab)&&data.proAnalytics?data.proAnalytics(q):data.proDashboard(q));if(request!==seq||!shell.isConnected)return;status.remove();
   if(tab==='statistics'){lastReport=report;lastQuery=key;}

   if(tab==='locations')locations(report);
   else if(tab==='alerts')alerts(report);
   else if(tab==='team')team(report);
   else if(subpage==='reports'){renderDetailContext(pad,'Reportes y descargas','Exportación del ámbito y periodo seleccionados','note-pencil');if(report.export)pad.append(action('Descargar reporte CSV',async()=>{const id=seq;try{const exported=await data.proDashboard({...q,p_export:true});if(id===seq&&shell.isConnected)download(exported);}catch(e){if(id===seq)empty(pad,e.message||'No se pudo descargar.');}},'btn primary','note-pencil'));else empty(pad,'No tienes autorización para exportar este reporte.');}
   else if(subpage?.metric)renderMetricDetail(pad,report,period,subpage.metric,detail=>navigate('statistics',detail),id=>move('statistics',null,{drill:true,branch:id}));
   else if(subpage?.kind)renderEntityDetail(pad,report,period,subpage,detail=>navigate('statistics',detail));
   else stats(report,q);
   restorePosition();
  }catch(e){if(request!==seq||!shell.isConnected)return;status.textContent=e.message||'No se pudo cargar el resumen.';pad.append(action('Reintentar',render),action('Reportar un problema',()=>window.TemporuMonitor?.open('pro')));}
 }
 render();
}

