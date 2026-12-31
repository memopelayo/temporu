import {esc,hhmm,t12,longDate,money,addDays} from './util.js?v=4eeeb7f0e3';
import {ic} from './icons.js?v=9435651878';
import {openSheet,closeSheet} from './dom.js?v=dee1b89adc';
import {waHref} from './messages.js?v=5d6d731a5f';
import {cityClock,nearStartText} from './team/agenda-editor.js?v=20261231ausencias';

const text=(v)=>esc(String(v??''));
const time=(m)=>t12(hhmm(Number(m)));
const day=(d)=>longDate(d);
const uuid=()=>crypto.randomUUID();
const labels={pending:'Pendiente de aviso',proposal:'Pendiente de reagendar',response:'Solicita otra alternativa',reassigned:'Reasignada',rescheduled:'Reagendada',transferred:'Transferida',cancelled:'Cancelada por el negocio',external:'Cambio registrado'};
const resolved=i=>['reassigned','rescheduled','transferred','cancelled','external'].includes(i.outcome);
const methods=[['whatsapp','WhatsApp'],['phone','Llamada'],['email','Correo'],['in_person','Presencial'],['other','Otro']];
const options=(rows,current='')=>rows.map(([value,label])=>'<option value="'+text(value)+'"'+(current===value?' selected':'')+'>'+text(label)+'</option>').join('');
const btn=(label,action,kind='outline',attr='')=>'<button type="button" class="btn '+kind+'" data-absence-action="'+action+'" '+attr+'>'+label+'</button>';
const pill=(label,tone='')=>'<span class="abs-pill '+tone+'">'+text(label)+'</span>';
export const offerUrl=token=>new URL('/cita.html#ausencia='+encodeURIComponent(token),location.origin).href;
export function absenceUrgency(original,clock=cityClock()){
 const d=Date.parse(original.date+'T00:00:00Z')-Date.parse(clock.date+'T00:00:00Z');
 const remaining=d/60000+Number(original.start_min)-Number(clock.minute??clock.minutes??0);
 return remaining<30?'urgent':remaining<120?'attention':'normal';
}
function caseCount(c){return c.items?.length||0;}
export function elapsedAdmin(i,clock=cityClock()){
 if(i.archived_elapsed)return true;if(i.finished_at||!i.original?.date||i.original.end_min==null)return false;
 const end=stamp(i.original.date,i.original.end_min),currentTime=stamp(clock.date,clock.minute??clock.minutes??0);
 return end<=currentTime&&!(i.current?.status==='confirmada'&&['reassigned','rescheduled','transferred','external'].includes(i.outcome)&&stamp(i.current.date,i.current.end_min)>currentTime);
}
export function adminDone(i,clock=cityClock()){return Boolean(i.finished_at||elapsedAdmin(i,clock));}
function countDone(c,clock=cityClock()){return (c.items||[]).filter(i=>adminDone(i,clock)).length;}
function active(c,clock=cityClock()){return c.reason!=='horario'&&!c.released_at&&(c.end_date>clock.date||c.end_date===clock.date&&c.end_min>Number(clock.minute??clock.minutes??0));}
const stageNames=['Registrar ausencia','Seguimiento'];
export const MAX_ABSENCE_OPTIONS=3;
export function absenceStep(view,c,i){
 if(view==='create')return 1;
 if(view==='case')return c&&countDone(c)===caseCount(c)?0:2;
 if(['options','cancel','keep'].includes(view))return 0;
 if(view==='accept'||view==='item')return 0;
 return 0;
}
function progress(step){return step?'<div class="abs-steps"><div><b>Paso '+step+' de 2</b><span>'+stageNames[step-1]+'</span></div><div class="abs-step-bars" aria-label="Paso '+step+' de 2">'+stageNames.map((n,k)=>'<i class="'+(k<step?'filled':'')+'" aria-hidden="true"></i>').join('')+'</div></div>':'';}
const minute=s=>{const [h,m]=String(s).split(':').map(Number);return h*60+m;};
export function absencePeriod(d,clock){
 return {from:['custom','vacation'].includes(d.period)?d.from:clock.date,to:['custom','vacation'].includes(d.period)?d.to:clock.date,start:d.period==='custom'?minute(d.start):d.period==='now'?Math.min(1439,Number(clock.minute??clock.minutes??0)):0,end:d.period==='custom'?minute(d.end):1440};
}
const stamp=(d,m)=>Date.parse(d+'T00:00:00Z')+Number(m)*60000;
export function eligibleStaff(staff,cases,period){
 return staff.filter(s=>s.active!==false&&!cases.some(c=>c.staff_id===s.id&&c.reason!=='horario'&&!c.released_at&&stamp(c.start_date,c.start_min)<stamp(period.to,period.end)&&stamp(c.end_date,c.end_min)>stamp(period.from,period.start)));
}
export function caseGroup(c,clock=cityClock()){return active(c,clock)?'active':countDone(c,clock)<caseCount(c)?'pending':'history';}
function caseLabel(c){return c.reason==='horario'?'Cambio de horario':active(c)?'Ausente':c.released_at?'Regreso registrado':'Ausencia terminada';}
function periodLabel(c){return c.start_min===0&&c.end_min===1440?'Todo el día':time(c.start_min)+' a '+(c.end_min===1440?'fin del día':time(c.end_min));}
function originalUnchanged(i){const a=i.original,n=i.current;return n.status==='confirmada'&&['business_id','staff_id','service_id','date','start_min','end_min','price'].every(k=>String(a[k])===String(n[k]));}
function canKeep(c,i,clock){return c.reason!=='horario'&&!active(c,clock)&&!adminDone(i,clock)&&!resolved(i)&&originalUnchanged(i)&&stamp(i.original.date,i.original.start_min)>stamp(clock.date,clock.minute??clock.minutes??0);}
function title(title,sub,back=false){return '<div class="abs-title"><div>'+(back?btn(ic('arrow-left',17)+' Volver','back','ghost sm'):'')+'<h2>'+text(title)+'</h2>'+(sub?'<p>'+text(sub)+'</p>':'')+'</div>'+btn(ic('x',20),'close','ghost abs-close','aria-label="Cerrar gestión de ausencias"')+'</div>';}
function field(label,control){return '<label class="abs-field"><span>'+text(label)+'</span>'+control+'</label>';}
function select(name,rows,current){return '<select id="'+name+'">'+options(rows,current)+'</select>';}
const input=(id,type,value,more='')=>'<input id="'+id+'" type="'+type+'" value="'+text(value)+'" '+more+'>';
function status(i){if(elapsedAdmin(i))return pill('Archivada · horario transcurrido','good');return i.finished_at?pill(i.outcome==='external'&&originalUnchanged(i)?'Cita original conservada':'Finalizada','good'):pill(i.outcome==='external'&&originalUnchanged(i)?'Cita original conservada':labels[i.outcome]||'Pendiente',resolved(i)?'good':i.outcome==='response'?'hot':'wait');}
function urgency(i){if(adminDone(i)||resolved(i))return '';const u=absenceUrgency(i.original);return u==='urgent'?pill('Urgente','hot'):u==='attention'?pill('Requiere atención','wait'):'';}
function stats(c){const total=caseCount(c),done=countDone(c),remaining=total-done;return '<div class="abs-stats"><div><small>Afectadas</small><strong>'+total+'</strong></div><div><small>Finalizadas</small><strong>'+done+'</strong></div><div><small>Pendientes</small><strong'+(remaining?' class="abs-warn"':'')+'>'+remaining+'</strong></div></div><div class="abs-progress" role="progressbar" aria-label="Casos finalizados" aria-valuenow="'+done+'" aria-valuemax="'+Math.max(total,1)+'"><i style="width:'+(total?done/total*100:100)+'%"></i></div>';}
function returnLabel(c){if(!c.released_at)return '';const t=cityClock(new Date(c.released_at));return 'Regresó '+day(t.date)+' · '+time(t.minute);}
function historyRow(c){return '<button type="button" class="abs-history-row" data-absence-action="case" data-id="'+text(c.id)+'"><span><b>'+text(c.staff_name)+'</b><small>'+text(day(c.start_date))+' · '+text(returnLabel(c)||caseLabel(c))+'</small></span>'+ic('caret-right',18)+'</button>';}
export function absenceBuckets(cases,clock=cityClock()){return {active:cases.filter(c=>caseGroup(c,clock)==='active'),pending:cases.filter(c=>caseGroup(c,clock)==='pending'),history:cases.filter(c=>caseGroup(c,clock)==='history')};}
function summary(c,canWrite=true){return '<div class="abs-group"><div class="abs-line"><div><b>'+text(c.staff_name)+'</b><small>'+text(day(c.start_date))+(c.end_date!==c.start_date?' – '+text(day(c.end_date)):'')+' · '+text(periodLabel(c))+'</small></div>'+pill(caseLabel(c),active(c)?'wait':'good')+'</div>' +stats(c)+'<div class="abs-secondary">'+(active(c)&&canWrite?btn('Registrar regreso','release','primary','data-id="'+text(c.id)+'"'):'')+(countDone(c)<caseCount(c)||!canWrite?btn('Gestionar citas','case','outline','data-id="'+text(c.id)+'"'):'')+'</div>'+'</div>';}
function card(i,direct=false){const a=i.original,n=i.current;
return '<article class="abs-appointment"><div class="abs-line"><small>'+text(day(a.date))+' · '+text(time(a.start_min))+'</small>'+status(i)+'</div><h3>'+text(i.client_name)+'</h3><p>'+text(a.service_name)+' · '+text(money(a.price))+'</p>'+urgency(i)+(!elapsedAdmin(i)&&resolved(i)&&i.outcome!=='cancelled'?'<div class="abs-result">'+ic('check-circle',18)+' '+text(n.staff_name)+' · '+text(day(n.date))+' · '+text(time(n.start_min))+'</div>':'')+'<div class="abs-contact">'+(elapsedAdmin(i)?'Horario transcurrido. La cita conserva su estado: '+text(({cancelada:'Cancelada',confirmada:'Confirmada',completada:'Completada',no_show:'No se presentó'})[n.status]||n.status)+'.':i.accepted?ic('checks',16)+' Aceptación registrada':i.outcome==='cancelled'?(i.contacted_at?ic('checks',16)+' Cliente avisado':ic('chat-circle-text',16)+' Falta avisar al cliente'):i.outcome==='proposal'?(i.has_email&&i.mail==='sent'?ic('checks',16)+' Enlace enviado por correo':i.contacted_at?ic('checks',16)+' Aviso manual registrado':!i.has_email||i.mail_reason==='example'||i.mail==='failed'?ic('chat-circle-text',16)+' Falta contactar al cliente':ic('chat-circle-text',16)+' Correo en proceso'):'')+'</div>'+btn(adminDone(i)?'Consultar detalle':'Ver seguimiento','item',adminDone(i)?'ghost':'outline','data-id="'+text(i.id)+'"')+'</article>';}
const candidateKey=r=>[r.business_id,r.staff_id,r.service_id,r.day,r.start_min].join(':');
export function rankAbsenceChoices(rows,bid,start){const sorted=[...rows].sort((a,b)=>Math.abs(a.start_min-start)-Math.abs(b.start_min-start)||a.load-b.load);const result=[];for(const bucket of [sorted.filter(r=>r.business_id===bid&&r.start_min===start),sorted.filter(r=>r.business_id===bid&&r.start_min!==start),sorted.filter(r=>r.business_id!==bid),sorted]){for(const r of bucket){if(result.length>=MAX_ABSENCE_OPTIONS)break;if(!result.some(x=>candidateKey(x)===candidateKey(r))){result.push(r);if(bucket!==sorted)break;}}}return result;}
export function groupAlternatives(rows,bid,scope='local'){
 const groups=new Map();
 rows.forEach((r,k)=>{if((r.business_id===bid)!==(scope==='local'))return;const key=[r.business_id,r.staff_id,r.service_id,r.price].join(':');if(!groups.has(key))groups.set(key,{...r,slots:[]});groups.get(key).slots.push({...r,k});});
 return [...groups.values()].map(g=>({...g,slots:g.slots.sort((a,b)=>a.start_min-b.start_min)})).sort((a,b)=>Number(b.slots.some(s=>s.rank===0))-Number(a.slots.some(s=>s.rank===0))||a.staff_name.localeCompare(b.staff_name));
}
function gridOptions(rows,selected,bid,scope,expanded){const groups=groupAlternatives(rows,bid,scope);const render=g=>'<article class="abs-slot-group"><div class="abs-line"><div><b>'+text(g.staff_name)+'</b><small>'+text(g.business_name)+' · '+text(g.service_name)+'</small></div><strong>'+text(money(g.price))+'</strong></div><div class="abs-slot-grid">'+g.slots.map(r=>'<button type="button" class="abs-slot'+(selected.has(candidateKey(r))?' chosen':'')+(r.rank===0?' original':'')+'" aria-pressed="'+selected.has(candidateKey(r))+'" data-absence-action="pick" data-index="'+r.k+'">'+text(time(r.start_min))+(r.rank===0?'<small>Original</small>':'')+'</button>').join('')+'</div></article>';if(scope==='local')return groups.map(render).join('');const branches=new Map();for(const g of groups){if(!branches.has(g.business_id))branches.set(g.business_id,[]);branches.get(g.business_id).push(g);}const list=[...branches.values()].sort((a,b)=>Number(a[0].distance_km??Infinity)-Number(b[0].distance_km??Infinity)||a[0].business_name.localeCompare(b[0].business_name));return (list.length?'<small class="abs-muted">'+(list.every(g=>Number.isFinite(g[0].distance_km))?'Ordenadas por cercanía':'Sucursales por nombre')+'</small>':'')+list.map(gs=>{const g=gs[0],open=expanded===g.business_id;return '<article class="abs-slot-group">'+btn(text(g.business_name)+' · '+gs.length+' profesionales '+(Number.isFinite(g.distance_km)?'· '+g.distance_km.toFixed(1)+' km ':'')+ic(open?'caret-up':'caret-down',16),'branch','outline','data-branch="'+text(g.business_id)+'" aria-expanded="'+open+'"')+(open?gs.map(render).join(''):'')+'</article>';}).join('');}
const methodsHtml=(id='abs-method')=>field('Medio de contacto',select(id,[['','Selecciona el medio'],...methods]));
const optionLabel=x=>day(x.day)+' · '+time(x.start_min)+' · '+x.staff_name+' · '+x.business_name;
export function proposalWhatsApp(i,site){const a=i.original;const opts=i.offer?.options||[];const url=new URL('/cita.html#ausencia='+encodeURIComponent(i.offer.token),site).href;return 'Hola, '+i.client_name+'. Por un imprevisto, necesitamos cambiar tu cita de '+a.service_name+' del '+day(a.date)+' a las '+time(a.start_min)+'.\n\n'+(opts.length?'Te proponemos:\n'+opts.map((x,k)=>(k+1)+'. '+optionLabel(x)+' · '+money(x.price)).join('\n')+'\n\n':'')+ (i.offer?.direct_rebook?'Consulta los horarios disponibles y elige tu nueva cita aquí:\n':'Confirma la opción que prefieras aquí (los horarios se validan al confirmar):\n')+url+'\n\nTambién puedes respondernos por este medio. Disculpa las molestias.';}
export function cancellationWhatsApp(i){const a=i.original;return 'Hola, '+i.client_name+'. Lamentamos informarte que, por un imprevisto del negocio, cancelamos tu cita de '+a.service_name+' del '+day(a.date)+' a las '+time(a.start_min)+'. Disculpa las molestias. Si deseas reagendar, contáctanos por aquí.';}
export function absenceMailStatus(i){if(!i.has_email)return ['Sin correo registrado','wait'];if(i.mail_reason==='example')return ['Correo deshabilitado para cita de muestra','wait'];return ({pending:['Correo en cola','wait'],sending:['Correo en proceso','wait'],sent:['Envío registrado','good'],failed:['Correo no enviado','hot'],unknown:['Entrega sin confirmar','wait']})[i.mail]||['Correo no generado','wait'];}
function mailLine(i){const [label,tone]=absenceMailStatus(i);return '<div class="abs-channel"><span>'+'Correo</span>'+pill(label,tone)+'</div>';}
function waAction(i,body){return '<a class="btn primary abs-wa-send" href="'+text(waHref(i.whatsapp,body))+'" target="_blank" rel="noopener">'+ic('whatsapp-logo',19)+(i.whatsapp?' Enviar por WhatsApp':' Abrir WhatsApp')+'</a>';}
function channels(i,body){return '<section class="abs-delivery">'+mailLine(i)+waAction(i,body)+'<small>'+(i.whatsapp?'Pulsa Enviar en WhatsApp.':'Sin número registrado: elige el contacto correcto.')+'</small></section>';}
function optionSummary(rows){return rows.length?'<div class="abs-proposal-list">'+[...rows].sort((a,b)=>a.day.localeCompare(b.day)||a.start_min-b.start_min).map(x=>'<div><b>'+text(day(x.day))+' · '+text(time(x.start_min))+(x.duration?' a '+text(time(x.start_min+x.duration)):'')+'</b><small>'+text(x.staff_name)+' · '+text(x.business_name)+' · '+text(money(x.price))+'</small></div>').join('')+'</div>':'';}
function itemCard(i){return card(i).replace(/<button[^>]+data-absence-action="item"[^>]*>.*?<\/button>/,'');}
const realOptions=(offer)=>offer?.options||[];

// Wake the authenticated dispatcher after the outbox transaction commits.
// The scheduled job is still the durable fallback if the browser closes.
export async function dispatchPendingAbsenceMail(items,bid,send){
 if(typeof send!=='function')return;
 const ids=[...new Set((items||[]).filter(i=>i.has_email&&i.mail==='pending'&&i.current?.id).map(i=>i.current.id))];
 for(let n=0;n<ids.length;n+=3)await Promise.allSettled(ids.slice(n,n+3).map(appointment=>Promise.resolve().then(()=>send({business:bid,appointment}))));
}

export function openAbsenceManager({data:rawData,bid,staff,multiBranch=true,canWrite=true,onClose=()=>{},initialCase=null,initialVacationStaff=null}){
 const readMethods=new Set(['absenceList','absenceCandidates','absencePublicOffer']);
 let uncertain=false,loaded=false,scope='local',expanded=null;
 const data=new Proxy(rawData,{get(target,name){const fn=target[name];if(typeof fn!=='function')return fn;return (...args)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{if(!readMethods.has(name))uncertain=true;reject(Error(readMethods.has(name)?'La consulta tardó demasiado. Intenta nuevamente.':'No pudimos comprobar el resultado. Actualiza la gestión antes de repetir.'));},15000);
  Promise.resolve().then(()=>fn.apply(target,args)).then(v=>{clearTimeout(timer);resolve(v);},e=>{clearTimeout(timer);reject(e);});
 });}});

 const instance=uuid();
 let activeAction='',cases=[],caseId=null,itemId=null,view='list',busy=false,error='',draft=null,rows=[],selected=new Map(),offer=null,requestId=null,suggestions=[],paintedView='';
 const current=()=>cases.find(c=>c.id===caseId),item=()=>current()?.items?.find(i=>i.id===itemId);
 const root=()=>document.querySelector('#sheetbg [data-absence-manager="'+instance+'"]');
 const connected=()=>Boolean(root());
 const now=()=>cityClock();
 const available=d=>eligibleStaff(staff,cases,absencePeriod(d,now()));
 const defaultDraft=()=>{const c=now();return {staff:'',period:'today',from:c.date,to:c.date,start:'09:00',end:'18:00',reason:'imprevisto',id:uuid()};};
 const selectableToday=()=>available({period:'today'}).length>0;
 const group=(label,cs)=>cs.length?'<section class="abs-list-section"><h3>'+label+' ('+cs.length+')</h3>'+cs.map(c=>summary(c,canWrite)).join('')+'</section>':'';

 function content(){
  const c=current(),i=item();
  if(view==='create'){
   const d=draft,eligible=available(d);if(!eligible.some(s=>s.id===d.staff))d.staff=eligible[0]?.id||'';
   return title('Registrar ausencia','Bloquea la disponibilidad y avisa a los clientes afectados.',true)
    +field('Profesional',select('abs-staff',[['','Selecciona profesional'],...eligible.map(s=>[s.id,s.name])],d.staff))
    +field('Periodo',select('abs-period',[['today','Ausencia de día completo'],['now','Desde ahora hasta el cierre'],['custom','Periodo personalizado'],['vacation','Vacaciones / días completos']],d.period))
    +(d.period==='vacation'?'<div class="abs-two">'+field('Desde',input('abs-from','date',d.from,'min="'+now().date+'"'))+field('Hasta (inclusive)',input('abs-to','date',d.to,'min="'+now().date+'"'))+'</div>':'')
    +(d.period==='custom'?'<div class="abs-two">'+field('Desde',input('abs-from','date',d.from,'min="'+now().date+'"'))+field('Hasta',input('abs-to','date',d.to,'min="'+now().date+'"'))+field('Hora inicial',input('abs-start','time',d.start))+field('Hora final',input('abs-end','time',d.end))+'</div>':'')
    +(!eligible.length?'<p class="abs-note">No hay profesionales elegibles para este periodo. Selecciona otro periodo.</p>':'')+field('Motivo',select('abs-reason',[['imprevisto','Imprevisto personal'],['salud','Enfermedad'],['otro','Otro'],['vacaciones','Vacaciones']],d.reason))
    +'<p class="abs-note">'+ic('info',18)+' Se enviará un enlace de cambio a los clientes con correo. Los demás aparecen para contactar. El motivo es privado.</p>'+btn('Registrar ausencia','register','primary',!d.staff||!loaded?'disabled':'');
  }
  if(view==='case'&&c){
   return title(c.staff_name,'Gestión de ausencia · '+day(c.start_date),true)+stats(c)
    +'<div class="abs-case-state">'+pill(active(c)?'Disponibilidad bloqueada':caseLabel(c),active(c)?'wait':'good')+(active(c)&&canWrite?btn(ic('check-circle',18)+' Registrar regreso','release','primary'):'')+'</div>'
    +(c.released_at?'<p class="abs-muted">'+text(returnLabel(c))+'</p>':'')+(canWrite&&c.items.some(i=>!adminDone(i,now())&&['pending','response'].includes(i.outcome)&&stamp(i.original.date,i.original.start_min)>stamp(now().date,now().minute))?btn('Generar enlaces pendientes','start_rebook','primary'):'')+(c.items.some(i=>!adminDone(i,now())&&i.offer?.token)?'<p class="abs-muted">Los clientes eligen su nuevo horario desde el enlace. Puedes seguir trabajando.</p>':'')+(c.items.length?c.items.map(i=>card(i,canWrite)).join(''):'<div class="abs-empty">No hay citas afectadas.</div>');
  }
  if(view==='options'&&i){
   return title('Reagendar cita',i.client_name+' · '+i.original.service_name+' · '+i.original.duration+' min',true)
    +'<p class="abs-note">Selecciona un horario que el cliente haya aceptado.</p>'
    +field('Consultar fecha',input('abs-day','date',draft.day,'min="'+now().date+'"'))
    
    +(multiBranch&&(rows.some(r=>r.business_id!==bid)||scope==='other')?'<div class="abs-scope">'+btn('Esta sucursal','scope_local',scope==='local'?'primary':'outline')+btn('Otras sucursales','scope_other',scope==='other'?'primary':'outline')+'</div>':'')
    +'<div class="abs-options abs-grid-options">'+(gridOptions(rows,selected,bid,scope,expanded)||'<div class="abs-empty">No hay horarios disponibles aquí para esta fecha.</div>')+'</div>'
    +([...selected.values()].some(r=>stamp(r.day,r.start_min)-stamp(now().date,now().minute)<=15*60000)?'<p class="abs-note">'+ic('clock',16)+' Un horario seleccionado empieza en 15 minutos o menos. Verifica que el cliente pueda llegar.</p>':'')
    +(selected.size?optionSummary([...selected.values()]):'')
    +'<div class="abs-sticky">'+(selected.size?field('¿Cómo confirmó el cliente?',select('abs-manual-method',[['','Selecciona el medio'],...methods],draft.method||'')):'')+(error?'<p class="abs-error" role="alert">'+text(error)+'</p>'+btn('Actualizar gestión','reload','outline'):'')+btn('Confirmar cambio','manual_rebook','primary',selected.size&&draft.method?'':'disabled')+'</div>';
  }
  if(view==='keep'&&i){return title('Mantener cita original',i.client_name,true)+itemCard(i)+'<p class="abs-note">Se conserva el horario y profesional originales. Si el cliente recibió alternativas, confirma cómo le avisaste que se conserva su cita.</p>'+methodsHtml()+btn('Confirmar cita original','keep_confirm','primary');}
  if(view==='cancel'&&i){return title('Cancelar cita','Esta acción no se puede deshacer desde aquí.',true)+itemCard(i)+'<div class="abs-confirm-panel"><h3>¿Confirmas la cancelación?</h3><p>Se cancelará la cita y se preparará el aviso por correo y WhatsApp.</p></div>'+btn('Confirmar cancelación','cancel_confirm','primary abs-danger-fill')+btn('Volver sin cancelar','back','ghost');}
  if(view==='item'&&i){
   const n=i.current,hasProposal=i.offer?.token&&i.outcome==='proposal',cancelled=i.outcome==='cancelled'||(resolved(i)&&n.status==='cancelada');
   let more='';
   if(!adminDone(i,now())&&canWrite){
    if(canKeep(c,i,now()))more+=btn('Mantener cita original','keep','primary');
    if(cancelled){
     more+=channels(i,cancellationWhatsApp(i));
     if(!i.contacted_at)more+='<section class="abs-follow"><h3>¿Ya avisaste al cliente?</h3>'+methodsHtml()+btn('Confirmar contacto y finalizar','contact_finish','primary')+'</section>';
     else more+=btn('Finalizar incidencia','finish','primary');
    }else if(resolved(i)){
     more+=mailLine(i);
     if(i.accepted&&i.contacted_at)more+=btn('Finalizar incidencia','finish','primary');
     else if(!i.contacted_at)more+='<section class="abs-follow"><h3>¿Ya avisaste al cliente?</h3>'+methodsHtml()+btn('Confirmar contacto','contact','primary')+'</section>';
    }else if(hasProposal){
     more+=mailLine(i)+'<p class="abs-muted">El cliente puede elegir cualquier horario disponible. El cambio se registra al confirmar.</p>';
     if(!i.has_email||i.mail_reason==='example'||['failed','unknown'].includes(i.mail)){
      more+=waAction(i,proposalWhatsApp(i,location.origin))+(i.whatsapp?'<a class="btn outline" href="tel:'+text(String(i.whatsapp).replace(/[^+0-9]/g,''))+'">Llamar al cliente</a>':'<p class="abs-note">Sin teléfono registrado. Contacta al cliente por otro medio.</p>');
      if(!i.contacted_at)more+=methodsHtml()+btn('Registrar aviso realizado','contact','outline');
      else more+=pill('Aviso manual registrado','good');
     }
     more+=btn('Reagendar manualmente','options','outline')+btn('Volver a ausencias','list','primary');
    }else{
     more+=btn('Generar enlace de cambio','start_rebook','primary');
     if(n.status==='cancelada'||n.business_id!==i.original.business_id||n.staff_id!==i.original.staff_id||n.date!==i.original.date||n.start_min!==i.original.start_min)
      more+=btn('Registrar cambio realizado por otra vía','external','outline');
    }
    if(i.has_email&&['pending','failed'].includes(i.mail))more+=btn('Reintentar correo','retry_mail','ghost sm');
   }else if(elapsedAdmin(i,now())){
    if(i.self_service_only)more+='<p class="abs-muted">El horario ya pasó. No tienes que hacer nada. El cliente aún puede elegir otra fecha desde su enlace vigente.</p>';
    if(i.has_email&&i.offer?.token)more+=mailLine(i);
   }else if(resolved(i))more+=mailLine(i);
   return title(adminDone(i,now())?'Detalle de cita':hasProposal?'Pendiente de reagendar':'Gestionar cita','',true)+itemCard(i)+'<div class="abs-actions">'+more+'</div>';
  }
  const buckets=absenceBuckets(cases,now());
  return title('Gestión de ausencias','Disponibilidad y seguimiento de citas.')+
   (canWrite?btn(ic('plus',18)+' Registrar ausencia','new','primary',loaded&&selectableToday()?'':'disabled'):'')+
   (loaded&&canWrite&&!selectableToday()?'<p class="abs-note">Todos los profesionales tienen una ausencia incompatible con el día completo de hoy.</p>'+btn('Registrar otro periodo','new_custom','outline'):'')+
   (!loaded?'<div class="abs-empty">Consultando ausencias…</div>':group('Ausencias activas',buckets.active)+group('Gestiones pendientes',buckets.pending)+
    (!buckets.active.length&&!buckets.pending.length?'<div class="abs-empty"><span>'+ic('check-circle',28)+'</span><b>No hay ausencias pendientes</b><p>Todo está al día.</p></div>':'')+
    (buckets.history.length?'<details class="abs-history"><summary>'+ic('clock-counter-clockwise',18)+' Historial de ausencias ('+buckets.history.length+')</summary><div>'+buckets.history.map(historyRow).join('')+'</div></details>':''));
 }
 function paint(){
  const step=absenceStep(view,current(),item());const html='<section class="abs-shell" data-absence-manager="'+instance+'" aria-label="Gestión de ausencias">'+progress(step)+content()+
   (error&&view!=='options'?'<p class="abs-error" role="alert">'+text(error)+'</p>'+btn('Actualizar gestión','reload','outline'):'')+(busy?'<p class="abs-loading" role="status">Consultando…</p>':'')+'</section>';
  const r=root();const oldScroll=r?.querySelector('.abs-selection-body')?.scrollTop||0; if(r){r.outerHTML=html;}else if(view==='list'&&!paintedView)openSheet(html);else return;
  const el=root();if(!el)return;
  const sheet=el.closest('.sheet');sheet?.classList.add('absence-sheet');sheet?.classList.toggle('abs-selection-sheet',view==='options');if(view==='options'){const footer=el.querySelector('.abs-sticky');if(footer){const scroll=document.createElement('div');scroll.className='abs-selection-body';const header=el.querySelector('.abs-title');const steps=el.querySelector('.abs-steps');for(const child of [...el.children])if(child!==header&&child!==steps&&child!==footer)scroll.append(child);el.insertBefore(scroll,footer);}}
  const surface=view+':'+(itemId||'');if(paintedView!==surface){if(sheet)sheet.scrollTop=0;paintedView=surface;}else if(view==='options'){const sc=el.querySelector('.abs-selection-body');if(sc)sc.scrollTop=oldScroll;}
  el.querySelectorAll('button').forEach(b=>{if((busy||uncertain&&b.dataset.absenceAction!=='reload')&&b.dataset.absenceAction!=='close'){b.disabled=true;if(activeAction===b.dataset.absenceAction){b.classList.add('is-pending');b.setAttribute('aria-busy','true');b.textContent=({'offer_confirm':'Enviando propuesta…','batch_send':'Enviando propuestas…','register':'Registrando ausencia…','manual_choose':'Confirmando cambio…','manual_rebook':'Confirmando cambio…','cancel_confirm':'Cancelando cita…','contact_finish':'Finalizando…','retry_mail':'Enviando correo…'})[activeAction]||'Procesando…';}}});
  el.addEventListener('change',change);el.addEventListener('click',click);
 }
 function val(id){return root()?.querySelector('#'+id)?.value;}
 function remember(){if(view==='create'){for(const k of ['staff','period','from','to','start','end','reason'])draft[k]=val('abs-'+k)||draft[k];}if(view==='options')draft.day=val('abs-day')||draft.day;}
 function change(e){
  if(busy)return;
  if(e.target.id==='abs-manual-method'){draft.method=e.target.value;error='';paint();return;}if(e.target.id==='abs-day'){remember();rows=[];selected.clear();return void run(find);}
  if(['abs-period','abs-from','abs-to','abs-start','abs-end'].includes(e.target.id)){remember();paint();}
 }
 async function run(task){if(busy)return;busy=true;error='';paint();try{await task();}catch(e){error=e.message?.includes('Ya existe una ausencia')?'Este profesional ya tiene una ausencia en ese periodo. Actualiza la gestión.':e.message||'No se pudo completar. Actualiza la gestión e intenta nuevamente.';}finally{busy=false;activeAction='';if(connected())paint();}}
 async function refresh(){cases=await data.absenceList(bid);loaded=true;if(initialVacationStaff){draft={...defaultDraft(),staff:initialVacationStaff,period:'vacation',reason:'vacaciones'};view='create';initialVacationStaff=null;}if(initialCase&&cases.some(c=>c.id===initialCase)){caseId=initialCase;view='case';initialCase=null;wakeMail(current());}}
 function wakeMail(c){if(!c||typeof rawData.sendAppointmentUpdate!=='function')return;
  void dispatchPendingAbsenceMail(c.items,bid,input=>rawData.sendAppointmentUpdate(input)).then(()=>{if(connected())void poll();});
 }
 async function send(i){if(i?.has_email&&data.sendAppointmentUpdate)await data.sendAppointmentUpdate({business:bid,appointment:i.current.id});}
 async function find(){if(!item()||adminDone(item(),now())){view='case';error='El horario original ya terminó. Consulta el historial.';return;}rows=(await data.absenceCandidates(bid,itemId,draft.day)).filter(r=>(multiBranch||r.business_id===bid)&&stamp(r.day,r.start_min)>stamp(now().date,now().minute));let lost=false;for(const [k,v] of selected)if(v.day===draft.day&&!rows.some(r=>candidateKey(r)===k)){selected.delete(k);lost=true;}if(lost)error='Un horario seleccionado dejó de estar disponible.';}
 async function validateSelected(){for(const d of new Set([...selected.values()].map(r=>r.day))){const valid=await data.absenceCandidates(bid,itemId,d);for(const [k,v] of selected)if(v.day===d&&(!valid.some(r=>(multiBranch||r.business_id===bid)&&candidateKey(r)===k)||stamp(v.day,v.start_min)<=stamp(now().date,now().minute))){selected.delete(k);error='Una opción dejó de estar disponible. Revisa los horarios.';}}}
 async function manual(action,extra={}){cases=await data.absenceManual({p_bid:bid,p_item:itemId,p_action:action,...extra});}
 function click(e){
  const b=e.target.closest('button[data-absence-action]');if(!b)return;
  const a=b.dataset.absenceAction;
  if(a==='close'){closeSheet();onClose();return;}
  if(busy)return;
  activeAction=a;
  if(a==='list'){view='list';itemId=null;caseId=null;paint();return;}
  if(a==='back'){offer=null;view=view==='create'||view==='case'?'list':['options','cancel','keep'].includes(view)?'item':'case';error='';paint();return;}
  if(a==='reload')return run(async()=>{await refresh();uncertain=false;if(view==='create'&&cases.some(c=>c.id===draft.id)){caseId=draft.id;view='case';}else if(view==='options')await find();else if(view==='review'&&item()?.outcome==='proposal')view='item';});
  if(uncertain)return;
  if(a==='new'||a==='new_custom'){draft=defaultDraft();if(a==='new_custom')draft.period='custom';view='create';paint();return;}
  if(a==='scope_local'||a==='scope_other'||a==='pick'||a==='branch'){const sc=root()?.querySelector('.abs-selection-body'),pos=sc?.scrollTop||0;if(a==='pick'){error='';const row=rows[Number(b.dataset.index)];if(!row)return;const key=candidateKey(row);if(selected.has(key))selected.delete(key);else{selected.clear();selected.set(key,row);}}else if(a==='branch')expanded=expanded===b.dataset.branch?null:b.dataset.branch;else {scope=a==='scope_local'?'local':'other';expanded=null;}paint();const next=root()?.querySelector('.abs-selection-body');if(next)next.scrollTop=a==='pick'||a==='branch'?pos:0;return;}

  if(a==='case'){caseId=b.dataset.id;view='case';paint();return;}
  if(a==='item'){itemId=b.dataset.id;offer=null;view='item';return run(refresh);}
  if(a==='register'){remember();const d={...draft};
   return run(async()=>{await refresh();if(cases.some(x=>x.id===d.id)){caseId=d.id;view='case';wakeMail(current());return;}const p=absencePeriod(d,now());if(!available(d).some(s=>s.id===d.staff))throw Error('Este profesional ya tiene una ausencia incompatible con el periodo. Selecciona otro.');cases=await data.absenceRegister({p_bid:bid,p_staff:d.staff,p_from:p.from,p_to:p.to,p_start:p.start,p_end:p.end,p_reason:d.period==='vacation'?'vacaciones':d.reason,p_id:d.id});caseId=d.id;view='case';wakeMail(current());});}
  if(a==='release'){if(b.dataset.id)caseId=b.dataset.id;if(!confirm('¿El profesional ya puede atender? Se liberará su disponibilidad; las citas modificadas no volverán al horario anterior.'))return;return run(async()=>{cases=await data.absenceRelease(bid,caseId);if(current()&&caseGroup(current(),now())==='history'){view='list';caseId=null;itemId=null;}});}
  if(a==='start_rebook')return run(async()=>{cases=await data.absenceStartRebooking(bid,caseId);view='case';wakeMail(current());});
  if(a==='direct_cancel'){itemId=b.dataset.id;view='cancel';paint();return;}
  if(a==='options'){if(b.dataset.id)itemId=b.dataset.id;if(!item()||adminDone(item(),now())){view='case';paint();return;}const original=item().original;draft={day:original.date>=now().date?original.date:now().date};requestId=uuid();selected=new Map();rows=[];scope='local';expanded=null;view='options';return run(find);}
  if(a==='find'){remember();rows=[];return run(find);}
  if(a==='manual_rebook'){const method=val('abs-manual-method');if(!method){error='Selecciona cómo aceptó el cliente.';paint();return;}return run(async()=>{await refresh();if(!item()||adminDone(item(),now())){view='case';return;}await validateSelected();if(!selected.size||error)return;cases=await data.absenceManualRebook(bid,itemId,[...selected.values()][0],method);view='item';wakeMail(current());});}
  if(a==='keep'){view='keep';paint();return;}
  if(a==='keep_confirm'){const method=val('abs-method');if(item()?.offer?.token&&!method){error='Selecciona cómo avisaste al cliente.';paint();return;}return run(async()=>{await manual('keep_original',{p_method:method||null,p_accepted:!!method});view='item';});}
  if(a==='cancel'){view='cancel';paint();return;}
  if(a==='cancel_confirm')return run(async()=>{await manual('cancel');offer=null;view='item';await send(item());await refresh();});
  if(a==='contact_finish'){const method=val('abs-method');if(!method){error='Selecciona cómo avisaste al cliente.';paint();return;}return run(async()=>{await manual('contact',{p_method:method});await manual('finish');});}
  if(a==='contact'){const method=val('abs-method');if(!method){error='Selecciona cómo avisaste al cliente.';paint();return;}return run(()=>manual('contact',{p_method:method}));}
  if(a==='external'){if(!confirm('¿Confirmas que el cliente aceptó el cambio registrado fuera de esta gestión?'))return;return run(()=>manual('review_external',{p_accepted:true}));}
  if(a==='finish')return run(()=>manual('finish'));
  if(a==='retry_mail')return run(async()=>{await send(item());await refresh();});
 }
 paint();void run(refresh);
 const poll=async()=>{if(!connected()){clearInterval(timer);document.removeEventListener('visibilitychange',poll);return;}if(busy||document.hidden||!['options','case','list','item','review'].includes(view))return;busy=true;try{await refresh();if(['options','review'].includes(view)){if(!item()||adminDone(item(),now())){view='case';error='El horario original ya terminó.';}else if(view==='options'){await find();}}}catch(e){error=e.message||'No se pudo actualizar.';}finally{busy=false;if(connected())paint();}};const timer=setInterval(poll,20000);document.addEventListener('visibilitychange',poll);
}

function publicSlots(rows,selection,localName){
 const branches=new Map();rows.forEach((x,k)=>{if(!branches.has(x.business_name))branches.set(x.business_name,new Map());const group=branches.get(x.business_name),key=[x.staff_id,x.service_id,x.price].join(':');if(!group.has(key))group.set(key,{...x,slots:[]});group.get(key).slots.push({...x,k});});
 return [...branches.entries()].sort(([a],[b])=>Number(b===localName)-Number(a===localName)||a.localeCompare(b)).map(([name,groups])=>'<section class="abs-list-section"><h3>'+text(name)+'</h3>'+[...groups.values()].map(g=>'<article class="abs-slot-group"><div class="abs-line"><b>'+text(g.staff_name)+'</b><strong>'+text(money(g.price))+'</strong></div><div class="abs-slot-grid">'+g.slots.sort((a,b)=>a.start_min-b.start_min).map(x=>'<label class="abs-slot'+(selection==='other:'+x.k?' chosen':'')+'"><input type="radio" name="offer-choice" value="other:'+x.k+'"'+(selection==='other:'+x.k?' checked':'')+'> '+text(time(x.start_min))+'</label>').join('')+'</div></article>').join('')+'</section>').join('');
}
export function mountAbsenceOffer(data,token,root){
 let offer=null,selection='',busy=false,error='',activeAction='',other=false,otherDay=cityClock().date,otherRows=[];
 const refresh=async()=>{if(data.absenceLatestToken)token=await data.absenceLatestToken(token)||token;offer=await data.absencePublicOffer(token);if(!offer)throw Error('No se encontró el enlace. Comunícate con el negocio.');if(offer.status==='open'&&offer.direct_rebook&&!other){other=true;const today=cityClock().date;otherDay=offer.appointment.date>=today&&stamp(offer.appointment.date,0)-stamp(today,0)<=13*86400000?offer.appointment.date:today;otherRows=await data.absenceOtherCandidates(token,otherDay);}};
 const render=()=>{
  let body='';
  if(!offer)body='<p class="abs-muted">Consultando tu cita…</p>';
  else if(offer.status==='confirmed')body='<div class="abs-success">'+ic('check-circle',44)+'<h2>'+ (offer.restored?'Tu cita original se mantiene':'Tu nueva cita está confirmada')+'</h2><p>'+text(offer.appointment.business_name)+' · '+text(offer.appointment.staff_name)+'<br>'+text(day(offer.appointment.date))+' · '+text(time(offer.appointment.start_min))+'</p><p>Conserva tu número de reservación '+text(offer.appointment.reference)+'.</p></div>';
  else if(offer.status==='response')body='<div class="abs-success"><h2>Solicitud recibida</h2><p>El negocio buscará otra alternativa. Tu cita sigue pendiente de resolución.</p></div>';
  else if(offer.status==='expired')body='<h2>Este enlace ya no está vigente</h2><p>Contacta al negocio para consultar las opciones actuales.</p>';
  else if(other){body='<h1>'+ (offer.direct_rebook?'Elige tu nueva cita':'Otros horarios disponibles')+'</h1><p class="abs-muted">'+text(offer.appointment.service_name)+' · '+text(offer.appointment.business_name)+' · Elige una fecha y un horario.</p>'+field('Fecha',input('public-other-day','date',otherDay,'min="'+cityClock().date+'" max="'+addDays(cityClock().date,13)+'"'))+publicSlots(otherRows,selection,offer.appointment.business_name)+(!otherRows.length&&!busy?'<p class="abs-muted">No hay horarios libres en esta fecha.</p>':'')+btn('Confirmar nueva cita','public_accept','primary',!selection||busy?'disabled':'')+(offer.direct_rebook?btn('Actualizar disponibilidad','public_refresh','ghost sm',busy?'disabled':''):btn('Volver a los horarios sugeridos','public_back','outline',busy?'disabled':'')+btn('Solicitar ayuda al negocio','public_help','ghost sm',busy?'disabled':''));}
  else {const ap=offer.appointment;body='<h1>Elige tu nueva cita</h1><p class="abs-muted">'+text(ap.business_name)+'</p><div class="abs-group"><small>Cita original</small><h3>'+text(ap.service_name)+'</h3><p>'+text(day(ap.date))+' · '+text(time(ap.start_min))+' · '+text(ap.staff_name)+' · '+text(money(ap.price))+'</p></div>'
   +(offer.options.some(x=>!x.available)?'<p class="abs-note">'+ic('info',18)+' La disponibilidad cambió. Selecciona una alternativa que siga libre.</p>':'')
   +'<div class="abs-options">'+offer.options.map(x=>'<label class="abs-option'+(!x.available?' unavailable':'')+'"><input type="radio" name="offer-choice" value="'+text(x.id)+'"'+(selection===x.id?' checked':'')+(!x.available?' disabled':'')+'><span><b>'+text(day(x.day))+' · '+text(time(x.start_min))+'</b><small>'+text(x.staff_name)+' · '+text(x.business_name)+' · '+text(money(x.price))+'</small>'+(!x.available?pill('Ya no disponible','wait'):'')+'</span></label>').join('')+'</div>'
   +btn(busy&&activeAction==='public_accept'?'Confirmando nueva cita…':'Confirmar nueva cita','public_accept','primary',!selection||busy?'disabled':'')+btn('Ver otros horarios disponibles','public_other','outline',busy?'disabled':'')+btn('Actualizar disponibilidad','public_refresh','ghost sm',busy?'disabled':'');}
  const picked=offer?.status==='open'&&selection?(selection.startsWith('other:')?otherRows[Number(selection.slice(6))]:offer.options.find(x=>x.id===selection)):null;
  const warning=picked&&nearStartText(picked.day||otherDay,picked.start_min);
  if(warning)body=body.replace(/(<button[^>]*data-absence-action="public_accept")/,'<p class="abs-note" role="status">'+text(warning)+' Confirma solo si puedes llegar a tiempo.</p>$1');
  root.innerHTML='<div class="abs-public"><div class="abs-public-brand">temporu</div><main class="abs-public-main">'+body+(error?'<p class="abs-error" role="alert">'+text(error)+'</p>':'')+'</main></div>';
 };
 async function run(task){if(busy)return;busy=true;error='';render();try{await task();}catch(e){error=e.message||'No se pudo completar.';try{await refresh();selection='';if(other&&offer.status==='open')otherRows=await data.absenceOtherCandidates(token,otherDay);}catch{}}finally{busy=false;render();}}
 root.addEventListener('change',e=>{if(e.target.name==='offer-choice'){selection=e.target.value;render();}else if(e.target.id==='public-other-day'){otherDay=e.target.value;selection='';void run(async()=>{otherRows=await data.absenceOtherCandidates(token,otherDay);});}});
 root.addEventListener('click',e=>{const b=e.target.closest('[data-absence-action]');if(!b||busy)return;const a=b.dataset.absenceAction;
  activeAction=a;
  if(a==='public_accept'&&selection)void run(async()=>{offer=selection.startsWith('other:')?await data.absenceAcceptOther(token,otherRows[Number(selection.slice(6))]):await data.absenceAccept(token,selection);if(data.sendAppointmentUpdate)await data.sendAppointmentUpdate({token});});
  if(a==='public_other')void run(async()=>{selection='';other=true;otherRows=await data.absenceOtherCandidates(token,otherDay);});
  if(a==='public_back')void run(async()=>{other=false;selection='';await refresh();});
  if(a==='public_help')void run(async()=>{offer=await data.absenceRequestOther(token);});
  if(a==='public_refresh')void run(async()=>{await refresh();selection='';if(other&&offer.status==='open')otherRows=await data.absenceOtherCandidates(token,otherDay);});
 });
 render();void run(refresh);
}


