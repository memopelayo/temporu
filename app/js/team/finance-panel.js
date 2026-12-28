// Read-only financial modules. Reports and individual quoted values are independent permissions.
import {chooseMembership,effectivePermissions} from './access.js?v=561b849608';
import {projectStatistics} from '../statistics-remote.js?v=eae8483847';
import {hasAdvancedStats,statsRange,statsCsv} from '../statistics.js?v=31a5e75722';
import {renderStatistics} from '../statistics-view.js?v=f1d4840379';
import {cityClock} from './agenda-editor.js?v=30ad8ede70';
import {esc,money,addDays,diffDays} from '../util.js?v=4eeeb7f0e3';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pageSize=50;
const keyFor=mode=>mode==='reports'?'finance.reports':'finance.income';
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&addDays(d,0)===d;
export const mayViewFinance=p=>p.has('finance.reports')||p.has('finance.income');
export function financeButtons(p){
 return (p.has('finance.reports')?'<button type="button" class="btn outline" data-tour="admin-finance" data-team-finance="reports">Estadísticas y reportes</button>':'')+
 (p.has('finance.income')?'<button type="button" class="btn outline" data-team-finance="income">Importes de citas</button>':'');
}
export function projectAdminReport(raw,args){
 // Plan is authoritative from this authorized report RPC; Solo is never accepted.
 if(!hasAdvancedStats(raw?.plan))throw Error('Reporte no disponible');
 return {plan:raw.plan,report:projectStatistics(raw,{args,plan:raw.plan})};
}
export function projectIncome(raw,from,to,after=null){
 if(!raw||raw.metric!=='booking_value_not_payment'||raw.currency!=='MXN'||raw.from!==from||raw.to!==to||!Array.isArray(raw.items)||raw.items.length>pageSize)throw Error('Importes no válidos');
 let previous=after;
 return raw.items.map(x=>{
  if(!x||!UUID.test(x.id)||(previous&&x.id<=previous)||!validDate(x.date)||x.date<from||x.date>to||typeof x.staff_name!=='string'||typeof x.service_name!=='string'||!['confirmada','cancelada'].includes(x.status)||!Number.isSafeInteger(x.quoted_value_mxn)||x.quoted_value_mxn<0)throw Error('Importes no válidos');
  previous=x.id;
  return {id:x.id,date:x.date,staff:x.staff_name,service:x.service_name,status:x.status,value:x.quoted_value_mxn};
 });
}
const wrap=html=>'<div class="scroll"><div class="pad team-pad">'+html+'</div></div>';
const button=(label,attr)=>'<button type="button" class="btn outline" '+attr+'>'+esc(label)+'</button>';
const back=button('Volver','data-tf-back');
export function renderIncome({from,to,items,hasPrev=false}){
 return '<div class="eyebrow">Caja</div><h1 class="h1">Importes de citas</h1><p class="helper">Importe registrado en cada cita, no dinero cobrado. Datos de ejemplo excluidos.</p><div class="stats-filters"><label class="stats-field">Desde<div class="inp"><input type="date" id="tf-from" value="'+esc(from)+'"></div></label><label class="stats-field">Hasta<div class="inp"><input type="date" id="tf-to" value="'+esc(to)+'"></div></label>'+button('Aplicar','data-tf-dates')+'</div>'+
 (items.length?'<div class="list">'+items.map(x=>'<div class="row"><span class="t"><span class="n">'+esc(x.service)+'</span><span class="d">'+esc(x.date+' · '+x.staff)+' · '+(x.status==='cancelada'?'Cancelada':'Confirmada')+'</span></span><b>'+esc(money(x.value))+'</b></div>').join('')+'</div>':'<p class="sub">Sin citas en este rango o página.</p>')+
 '<div class="btn-row">'+(hasPrev?button('Anterior','data-tf-prev'):'')+(items.length===pageSize?button('Siguiente','data-tf-next'):'')+'</div><p class="helper">Hasta 31 días por consulta. No incluye nombres de clientes ni información de contacto.</p>';
}
const catalog=(rows)=>rows.filter(x=>UUID.test(x.id)).map(x=>({id:x.id,name:x.label}));
function download(csv){
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='Temporu-estadisticas.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function printReport(root){
 const closed=[...root.querySelectorAll('.stats-detail:not([open])')];closed.forEach(x=>x.open=true);
 try{window.print();}finally{closed.forEach(x=>x.open=false);}
}
export function mountFinanceManager({root,data,member,userId,mode,onBack,saveCsv=download,print=printReport,now=()=>cityClock().date}){
 if(!['income','reports'].includes(mode))throw Error('Módulo no válido');
 const controller=new AbortController(),signal=controller.signal,key=keyFor(mode);
 let closed=false,epoch=0,busy=false,report=null,plan=null,items=[],cursors=[null],staff=[],services=[],note='';
 const ui={statsPeriod:'month',statsFrom:null,statsTo:null,statsStaff:'',statsService:''};
 let from=now().slice(0,7)+'-01',to=now();
 const clear=()=>{report=null;items=[];plan=null;};
 const safeError=()=>{clear();staff=[];services=[];root.innerHTML=wrap('<h1 class="h1">No se pudo consultar la información o tu acceso cambió.</h1>'+button('Reintentar','data-tf-refresh')+back);};
 function show(){
  if(closed)return;
  const contents=mode==='reports'?renderStatistics({business:{id:member.id,name:member.name,plan},staff,services,appointments:[]},ui,report.today,{status:'ready',report}):renderIncome({items,from,to,hasPrev:cursors.length>1});
  root.innerHTML=wrap(contents+(note?'<p class="note" role="status">'+esc(note)+'</p>':'')+button('Actualizar','data-tf-refresh')+back);
 }
 async function authorize(){
  if(chooseMembership(await data.team.businesses(),member.id).kind!=='admin')throw Error('access');
  if(!effectivePermissions(await data.team.permissions(member.id,userId)).has(key))throw Error('access');
 }
 async function load(action=null){
  if(closed)return;
  const id=++epoch;busy=true;clear();root.innerHTML=wrap('<h1 class="h1">Consultando información…</h1>'+back);
  try{
   await authorize();if(closed||id!==epoch)return;
   let result;
   if(mode==='reports'){
    const args={bid:member.id,period:ui.statsPeriod,from:ui.statsPeriod==='custom'?ui.statsFrom:null,to:ui.statsPeriod==='custom'?ui.statsTo:null,staff:ui.statsStaff||null,service:ui.statsService||null};
    result=projectAdminReport(await data.team.bookingStatistics(args),args);
   }else result=projectIncome(await data.team.financeLines({bid:member.id,from,to,after:cursors.at(-1),limit:pageSize}),from,to,cursors.at(-1));
   if(closed||id!==epoch)return;
   // Re-check effective grant after every response, including export/print, before rendering. RPC enforces on server too.
   await authorize();if(closed||id!==epoch)return;
   if(mode==='reports'){
    ({plan,report}=result);
    if(!ui.statsStaff&&!ui.statsService){staff=catalog([...new Map([...report.staff,...(report.occupancy?.byStaff||[])].map(x=>[x.id,x])).values()]);services=catalog(report.services);}
    if(!ui.statsFrom)ui.statsFrom=report.range.from;if(!ui.statsTo)ui.statsTo=report.range.to;
   }else items=result;
   show();if(action==='csv')saveCsv(statsCsv(report,plan));if(action==='print')print(root);
  }catch{if(!closed&&id===epoch)safeError();}
  finally{if(id===epoch)busy=false;}
 }
 const leave=()=>{closed=true;++epoch;clear();staff=[];services=[];controller.abort();onBack();};
 root.addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t||closed)return;
  if(t.hasAttribute('data-tf-back')){leave();return;}
  if(busy)return;note='';
  if(t.hasAttribute('data-tf-refresh')||t.hasAttribute('data-stats-retry'))return load();
  if(mode==='reports'&&report){
   if(['today','week','month','quarter','custom'].includes(t.dataset.statsPeriod)){
    ui.statsPeriod=t.dataset.statsPeriod;ui.statsFrom=report.range.from;ui.statsTo=report.range.to;
    ui.statsStaff='';ui.statsService='';staff=[];services=[];return load();
   }
   if(t.hasAttribute('data-stats-apply')){
    const a=root.querySelector('#stats-from')?.value,b=root.querySelector('#stats-to')?.value;
    try{statsRange(plan,'custom',now(),a,b);}catch{note='Elige un periodo válido de hasta 366 días.';show();return;}
    ui.statsFrom=a;ui.statsTo=b;ui.statsStaff='';ui.statsService='';staff=[];services=[];return load();
   }
   if(t.hasAttribute('data-stats-export'))return load('csv');
   if(t.hasAttribute('data-stats-print'))return load('print');
  }
  if(mode==='income'){
   if(t.hasAttribute('data-tf-dates')){
    const a=root.querySelector('#tf-from')?.value,b=root.querySelector('#tf-to')?.value;
    if(!validDate(a)||!validDate(b)||a>b||diffDays(b,a)>30){note='Elige un rango válido de hasta 31 días.';show();return;}
    from=a;to=b;cursors=[null];return load();
   }
   if(t.hasAttribute('data-tf-next')&&items.length===pageSize){cursors.push(items.at(-1).id);return load();}
   if(t.hasAttribute('data-tf-prev')&&cursors.length>1){cursors.pop();return load();}
  }
 },{signal});
 root.addEventListener('change',e=>{
  if(closed||busy||mode!=='reports'||!report)return;
  const {id,value}=e.target;
  if(id==='stats-staff'&&(value===''||staff.some(x=>x.id===value)))ui.statsStaff=value;
  else if(id==='stats-service'&&(value===''||services.some(x=>x.id===value)))ui.statsService=value;
  else return;
  note='';load();
 },{signal});
 document.addEventListener('visibilitychange',()=>{
  if(closed)return;
  if(document.hidden){++epoch;busy=false;clear();staff=[];services=[];root.innerHTML=wrap('<p class="sub">Información protegida.</p>'+back);}
  else {ui.statsStaff='';ui.statsService='';load();}
 },{signal});
 load();
 return leave;
}
