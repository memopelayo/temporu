import {esc,hhmm,t12,longDate,money} from './util.js?v=4eeeb7f0e3';
import {ic} from './icons.js?v=9435651878';
import {openSheet,closeSheet} from './dom.js?v=dee1b89adc';
import {waHref} from './messages.js?v=5d6d731a5f';
import {cityClock} from './team/agenda-editor.js?v=6b97ab7283';

const text=(v)=>esc(String(v??''));
const time=(m)=>t12(hhmm(Number(m)));
const day=(d)=>longDate(d);
const uuid=()=>crypto.randomUUID();
const labels={pending:'Por resolver',proposal:'Esperando respuesta',response:'Solicita otra alternativa',reassigned:'Reasignada',rescheduled:'Reagendada',transferred:'Transferida',cancelled:'Cancelada por el negocio',external:'Cambio registrado'};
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
function countDone(c){return (c.items||[]).filter(i=>i.finished_at).length;}
function active(c,clock=cityClock()){return !c.released_at&&(c.end_date>clock.date||c.end_date===clock.date&&c.end_min>Number(clock.minute??clock.minutes??0));}
function title(title,sub,back=false){return '<div class="abs-title"><div>'+(back?btn(ic('arrow-left',17)+' Volver','back','ghost sm'):'')+'<h2>'+text(title)+'</h2>'+(sub?'<p>'+text(sub)+'</p>':'')+'</div>'+btn(ic('x',20),'close','ghost abs-close','aria-label="Cerrar gestión de ausencias"')+'</div>';}
function field(label,control){return '<label class="abs-field"><span>'+text(label)+'</span>'+control+'</label>';}
function select(name,rows,current){return '<select id="'+name+'">'+options(rows,current)+'</select>';}
const input=(id,type,value,more='')=>'<input id="'+id+'" type="'+type+'" value="'+text(value)+'" '+more+'>';
function status(i){return i.finished_at?pill('Finalizada','good'):pill(labels[i.outcome]||'Pendiente',resolved(i)?'good':i.outcome==='response'?'hot':'wait');}
function urgency(i){if(i.finished_at||resolved(i))return '';const u=absenceUrgency(i.original);return u==='urgent'?pill('Urgente','hot'):u==='attention'?pill('Requiere atención','wait'):'';}
function stats(c){const total=caseCount(c),done=countDone(c),remaining=total-done;return '<div class="abs-stats"><div><small>Afectadas</small><strong>'+total+'</strong></div><div><small>Finalizadas</small><strong>'+done+'</strong></div><div><small>Pendientes</small><strong'+(remaining?' class="abs-warn"':'')+'>'+remaining+'</strong></div></div><div class="abs-progress" role="progressbar" aria-label="Casos finalizados" aria-valuenow="'+done+'" aria-valuemax="'+Math.max(total,1)+'"><i style="width:'+(total?done/total*100:100)+'%"></i></div>';}
function summary(c){return '<div class="abs-group"><div class="abs-line"><div><b>'+text(c.staff_name)+'</b><small>'+text(day(c.start_date))+(c.end_date!==c.start_date?' – '+text(day(c.end_date)):'')+' · '+text(time(c.start_min))+' a '+text(time(c.end_min))+'</small></div>'+pill(active(c)?'Ausente':'Periodo terminado',active(c)?'wait':'good')+'</div>'+stats(c)+btn('Gestionar ausencia','case','outline','data-id="'+text(c.id)+'"')+'</div>';}
function card(i){const a=i.original,n=i.current;
return '<article class="abs-appointment"><div class="abs-line"><small>'+text(day(a.date))+' · '+text(time(a.start_min))+'</small>'+status(i)+'</div><h3>'+text(i.client_name)+'</h3><p>'+text(a.service_name)+' · '+text(money(a.price))+'</p>'+urgency(i)+(resolved(i)&&i.outcome!=='cancelled'?'<div class="abs-result">'+ic('check-circle',18)+' '+text(n.staff_name)+' · '+text(day(n.date))+' · '+text(time(n.start_min))+'</div>':'')+'<div class="abs-contact">'+(i.accepted?ic('checks',16)+' Aceptación registrada':i.outcome==='cancelled'?(i.contacted_at?ic('checks',16)+' Cliente avisado':ic('chat-circle-text',16)+' Falta avisar al cliente'):i.outcome==='proposal'?ic('chat-circle-text',16)+' Propuesta pendiente de aceptación':'')+'</div>'+btn(i.finished_at?'Consultar detalle':'Resolver cita','item',i.finished_at?'ghost':'outline','data-id="'+text(i.id)+'"')+'</article>';}
const candidateKey=r=>[r.business_id,r.staff_id,r.service_id,r.day,r.start_min].join(':');
function optionsHtml(rows,selected){return rows.map((r,k)=>'<label class="abs-option"><input type="checkbox" data-absence-choice="'+k+'" '+(selected.has(candidateKey(r))?'checked':'')+'><span><b>'+text(time(r.start_min))+' · '+text(r.staff_name)+'</b><small>'+text(r.business_name)+' · '+text(r.service_name)+' · '+text(money(r.price))+'</small>'+(r.rank===0?pill('Horario original','good'):r.rank===2?pill('Otra sucursal','wait'):'')+'</span></label>').join('');}
const methodsHtml=(id='abs-method')=>field('Medio de contacto',select(id,[['','Selecciona el medio'],...methods]));
const optionLabel=x=>day(x.day)+' · '+time(x.start_min)+' · '+x.staff_name+' · '+x.business_name;
export function proposalWhatsApp(i,site){const a=i.original;const opts=i.offer?.options||[];const url=new URL('/cita.html#ausencia='+encodeURIComponent(i.offer.token),site).href;return 'Hola, '+i.client_name+'. Por un imprevisto, necesitamos cambiar tu cita de '+a.service_name+' del '+day(a.date)+' a las '+time(a.start_min)+'.\n\n'+(opts.length?'Te proponemos:\n'+opts.map((x,k)=>(k+1)+'. '+optionLabel(x)+' · '+money(x.price)).join('\n')+'\n\n':'')+'Confirma la opción que prefieras aquí (los horarios se validan al confirmar):\n'+url+'\n\nTambién puedes respondernos por este medio. Disculpa las molestias.';}
export function cancellationWhatsApp(i){const a=i.original;return 'Hola, '+i.client_name+'. Lamentamos informarte que, por un imprevisto del negocio, cancelamos tu cita de '+a.service_name+' del '+day(a.date)+' a las '+time(a.start_min)+'. Disculpa las molestias. Si deseas reagendar, contáctanos por aquí.';}
export function absenceMailStatus(i){if(!i.has_email)return ['Sin correo registrado','wait'];if(i.mail_reason==='example')return ['Correo deshabilitado para cita de muestra','wait'];return ({pending:['Correo en cola','wait'],sending:['Correo en proceso','wait'],sent:['Correo procesado','good'],failed:['Correo no enviado','hot'],unknown:['Entrega sin confirmar','wait']})[i.mail]||['Correo no generado','wait'];}
function mailLine(i){const [label,tone]=absenceMailStatus(i);return '<div class="abs-channel"><span>'+'Correo</span>'+pill(label,tone)+'</div>';}
function waAction(i,body){return '<a class="btn primary abs-wa-send" href="'+text(waHref(i.whatsapp,body))+'" target="_blank" rel="noopener">'+ic('whatsapp-logo',19)+(i.whatsapp?' Enviar por WhatsApp':' Abrir WhatsApp y elegir contacto')+'</a>';}
function channels(i,body){return '<section class="abs-delivery"><h3>Notificar al cliente</h3>'+mailLine(i)+'<div class="abs-channel"><span>'+ic('whatsapp-logo',19)+' WhatsApp</span>'+pill('Mensaje preparado','good')+'</div>'+waAction(i,body)+'<small>WhatsApp se abre con el mensaje escrito. Pulsa Enviar en WhatsApp.</small>'+(!i.whatsapp?'<small>Sin número registrado: elige el contacto correcto.</small>':'')+'</section>';}
function optionSummary(rows){return rows.length?'<div class="abs-proposal-list">'+rows.map(x=>'<div><b>'+text(day(x.day))+' · '+text(time(x.start_min))+'</b><small>'+text(x.staff_name)+' · '+text(x.business_name)+' · '+text(money(x.price))+'</small></div>').join('')+'</div>':'';}
function itemCard(i){return card(i).replace(/<button[^>]+data-absence-action="item"[^>]*>.*?<\/button>/,'');}
const realOptions=(offer)=>offer?.options||[];

export function openAbsenceManager({data,bid,staff,canWrite=true,onClose=()=>{},initialCase=null}){
 let activeAction='',cases=[],caseId=null,itemId=null,view='list',busy=false,error='',draft=null,rows=[],selected=new Map(),offer=null,requestId=null,suggestions=[],paintedView='';
 const current=()=>cases.find(c=>c.id===caseId),item=()=>current()?.items?.find(i=>i.id===itemId);
 const root=()=>document.querySelector('#sheetbg [data-absence-manager]');
 const connected=()=>Boolean(root());
 const now=()=>cityClock();
 function content(){
  const c=current(),i=item();
  if(view==='create'){
   const d=draft;
   return title('Registrar ausencia','Bloquea la disponibilidad sin cancelar las citas existentes.',true)
    +field('Profesional',select('abs-staff',staff.map(s=>[s.id,s.name]),d.staff))
    +field('Periodo',select('abs-period',[['today','Todo el día de hoy'],['now','Desde este momento'],['custom','Periodo personalizado']],d.period))
    +(d.period==='custom'?'<div class="abs-two">'+field('Desde',input('abs-from','date',d.from,'min="'+now().date+'"'))+field('Hasta',input('abs-to','date',d.to,'min="'+now().date+'"'))+field('Hora inicial',input('abs-start','time',d.start))+field('Hora final',input('abs-end','time',d.end))+'</div>':'')
    +field('Motivo',select('abs-reason',[['imprevisto','Imprevisto personal'],['salud','Enfermedad'],['otro','Otro']],d.reason))
    +'<p class="abs-note">'+ic('info',18)+' Las citas pendientes aparecerán en la gestión. El motivo no se comparte con el cliente.</p>'+btn('Registrar ausencia','register','primary');
  }
  if(view==='batch'&&c){
   return title('Sugerencias de reasignación','Revisa las alternativas antes de ofrecerlas al cliente.',true)+suggestions.map(x=>'<div class="abs-appointment"><h3>'+text(x.name)+'</h3>'+(x.option?'<p>'+text(day(x.option.day))+' · '+text(time(x.option.start_min))+' · '+text(x.option.staff_name)+' · '+text(x.option.business_name)+'</p>':'<p>Sin alternativa en el mismo horario; revisa individualmente.</p>')+'</div>').join('')+btn('Preparar propuestas','batch_send','primary',suggestions.some(x=>x.option)?'':'disabled');
  }
  if(view==='case'&&c){
   return title(c.staff_name,'Gestión de ausencia · '+day(c.start_date),true)+stats(c)
    +'<div class="abs-case-state">'+pill(active(c)?'Disponibilidad bloqueada':'Periodo terminado',active(c)?'wait':'good')+
     (active(c)&&canWrite?btn('Registrar regreso','release','ghost sm'):'')+'</div>'
    +(canWrite&&c.items.some(i=>!i.finished_at&&i.outcome==='pending')?btn('Sugerir reasignaciones','batch','outline'):'')+(c.items.length?c.items.map(card).join(''):'<div class="abs-empty">No hay citas afectadas.</div>');
  }
  if(view==='options'&&i){
   return title('Proponer alternativas',i.client_name+' · '+i.original.service_name,true)
    +'<p class="abs-note">Selecciona hasta 12 horarios. No se bloquean hasta que el cliente confirme.</p>'
    +field('Consultar fecha',input('abs-day','date',draft.day,'min="'+now().date+'"'))
    +btn(ic('arrow-clockwise',18)+' Consultar disponibilidad','find','outline')
    +'<div class="abs-options">'+(rows.length?optionsHtml(rows,selected):'<div class="abs-empty">No hay horarios disponibles en esta fecha. Consulta otro día.</div>')+'</div>'
    +'<div class="abs-sticky">'+text(selected.size)+' seleccionada(s) '+btn('Enviar propuesta','offer','primary',''+(selected.size?'':'disabled'))+'</div>';
  }
  if(view==='cancel'&&i){return title('Cancelar cita','Esta acción no se puede deshacer desde aquí.',true)+itemCard(i)+'<div class="abs-confirm-panel"><h3>¿Confirmas la cancelación?</h3><p>Se cancelará la cita y se preparará el aviso por correo y WhatsApp.</p></div>'+btn('Confirmar cancelación','cancel_confirm','primary abs-danger-fill')+btn('Volver sin cancelar','back','ghost');}
  if(view==='accept'&&i){const valid=realOptions(offer).filter(x=>x.available);return title('Registrar aceptación','Solo si el cliente ya aceptó por otra vía.',true)+itemCard(i)+(busy&&!offer?'<p class="abs-muted">Consultando alternativas vigentes…</p>':valid.length?field('Alternativa aceptada',select('abs-option',[...(valid.length>1?[['','Selecciona la alternativa']]:[]),...valid.map(x=>[x.id,optionLabel(x)+' · '+money(x.price)])]))+field('¿Por dónde aceptó?',select('abs-manual-method',[['','Selecciona el medio'],...methods]))+btn('Confirmar aceptación y cambio','manual_choose','primary'):'<p class="abs-note">No hay alternativas disponibles. Regresa y propón otro horario.</p>')+btn('Volver','back','ghost');}
  if(view==='item'&&i){
   const n=i.current,hasProposal=i.offer?.token&&i.outcome==='proposal',cancelled=i.outcome==='cancelled'||(resolved(i)&&n.status==='cancelada');
   let more='';
   if(!i.finished_at&&canWrite){
    if(cancelled){
     more+=channels(i,cancellationWhatsApp(i));
     if(!i.contacted_at)more+='<section class="abs-follow"><h3>¿Ya avisaste al cliente?</h3>'+methodsHtml()+btn('Confirmar contacto y finalizar','contact_finish','primary')+'</section>';
     else more+=btn('Finalizar incidencia','finish','primary');
    }else if(resolved(i)){
     more+=mailLine(i);
     if(i.accepted&&i.contacted_at)more+=btn('Finalizar incidencia','finish','primary');
     else if(!i.contacted_at)more+='<section class="abs-follow"><h3>¿Ya avisaste al cliente?</h3>'+methodsHtml()+btn('Confirmar contacto','contact','primary')+'</section>';
    }else if(hasProposal){
     more+=optionSummary(i.offer.options||[])+channels(i,proposalWhatsApp(i,location.origin))
      +'<section class="abs-follow"><h3>Esperando respuesta</h3><p>Si acepta desde el enlace, el cambio queda registrado automáticamente.</p>'+btn('Registrar aceptación manual','manual_options','outline')+btn('Actualizar estado','refresh_item','ghost sm')+'</section>'
      +'<div class="abs-secondary">'+btn('Proponer otras alternativas','options','ghost sm')+btn('Cancelar cita','cancel','ghost abs-danger sm')+'</div>';
    }else{
     more+=btn('Proponer alternativas','options','primary')+btn('Cancelar cita por ausencia','cancel','ghost abs-danger');
     if(n.status==='cancelada'||n.business_id!==i.original.business_id||n.staff_id!==i.original.staff_id||n.date!==i.original.date||n.start_min!==i.original.start_min)
      more+=btn('Registrar cambio realizado por otra vía','external','outline');
    }
    if(i.has_email&&['pending','failed'].includes(i.mail))more+=btn('Reintentar correo','retry_mail','ghost sm');
   }else if(resolved(i))more+=mailLine(i);
   return title('Gestionar cita','',true)+itemCard(i)+'<div class="abs-actions">'+more+'</div>';
  }
  return title('Gestión de ausencias','Disponibilidad y seguimiento de citas.')+
   (canWrite?btn(ic('plus',18)+' Registrar ausencia','new','primary'):'')+
   (cases.length?cases.map(summary).join(''):'<div class="abs-empty"><span>'+ic('calendar-x',28)+'</span><b>Sin ausencias registradas</b><p>Si un profesional falta, aquí podrás proteger su agenda y recuperar sus citas.</p></div>');
 }
 function paint(){
  const html='<section class="abs-shell" data-absence-manager aria-label="Gestión de ausencias">'+content()+
   (error?'<p class="abs-error" role="alert">'+text(error)+'</p>':'')+(busy?'<p class="abs-loading" role="status">Consultando…</p>':'')+'</section>';
  const r=root(); if(r){r.outerHTML=html;}else if(view==='list')openSheet(html);else return;
  const el=root();if(!el)return;
  const sheet=el.closest('.sheet');sheet?.classList.add('absence-sheet');
  const surface=view+':'+(itemId||'');if(paintedView!==surface){if(sheet)sheet.scrollTop=0;paintedView=surface;}
  el.querySelectorAll('button').forEach(b=>{if(busy&&b.dataset.absenceAction!=='close'){b.disabled=true;if(activeAction===b.dataset.absenceAction){b.classList.add('is-pending');b.setAttribute('aria-busy','true');b.textContent=({'offer':'Enviando propuesta…','batch_send':'Enviando propuestas…','register':'Registrando ausencia…','manual_choose':'Confirmando cambio…','cancel_confirm':'Cancelando cita…','contact_finish':'Finalizando…','retry_mail':'Enviando correo…'})[activeAction]||'Procesando…';}}});
  el.addEventListener('change',change);el.addEventListener('click',click);
 }
 function val(id){return root()?.querySelector('#'+id)?.value;}
 function remember(){if(view==='create'){for(const k of ['staff','period','from','to','start','end','reason'])draft[k]=val('abs-'+k)||draft[k];}if(view==='options')draft.day=val('abs-day')||draft.day;}
 function change(e){
  if(busy)return;
  const k=e.target.dataset.absenceChoice;
  if(k!==undefined){const row=rows[Number(k)];if(!row)return;const key=candidateKey(row);if(e.target.checked&&selected.size<12)selected.set(key,row);else selected.delete(key);const scroll=root()?.querySelector('.abs-options')?.scrollTop||0;paint();if(root()?.querySelector('.abs-options'))root().querySelector('.abs-options').scrollTop=scroll;return;}
  if(e.target.id==='abs-period'){remember();paint();}
 }
 async function run(task){if(busy)return;busy=true;error='';paint();try{await task();}catch(e){error=e.message||'No se pudo completar.';}finally{busy=false;activeAction='';if(connected())paint();}}
 async function refresh(){cases=await data.absenceList(bid);if(initialCase&&cases.some(c=>c.id===initialCase)){caseId=initialCase;view='case';initialCase=null;}}
 async function send(i){if(i?.has_email&&data.sendAppointmentUpdate)await data.sendAppointmentUpdate({business:bid,appointment:i.current.id});}
 async function find(){rows=await data.absenceCandidates(bid,itemId,draft.day);}
 async function manual(action,extra={}){cases=await data.absenceManual({p_bid:bid,p_item:itemId,p_action:action,...extra});}
 function click(e){
  const b=e.target.closest('button[data-absence-action]');if(!b)return;
  const a=b.dataset.absenceAction;
  if(a==='close'){closeSheet();onClose();return;}
  if(busy)return;
  activeAction=a;
  if(a==='back'){offer=null;view=view==='create'||view==='case'?'list':['options','cancel','accept'].includes(view)?'item':'case';error='';paint();return;}
  if(a==='new'){const c=now();draft={staff:staff[0]?.id,period:'today',from:c.date,to:c.date,start:'09:00',end:'18:00',reason:'imprevisto',id:uuid()};view='create';paint();return;}
  if(a==='case'){caseId=b.dataset.id;view='case';paint();return;}
  if(a==='item'){itemId=b.dataset.id;offer=null;view='item';return run(refresh);}
  if(a==='register'){remember();const d={...draft};const c=now();const mins=s=>Number(s.split(':')[0])*60+Number(s.split(':')[1]);const currentMin=Number(c.minute??c.minutes??0);
   return run(async()=>{cases=await data.absenceRegister({p_bid:bid,p_staff:d.staff,p_from:d.period==='custom'?d.from:c.date,p_to:d.period==='custom'?d.to:c.date,p_start:d.period==='custom'?mins(d.start):d.period==='now'?Math.min(1439,currentMin):0,p_end:d.period==='custom'?mins(d.end):1440,p_reason:d.reason,p_id:d.id});caseId=d.id;view='case';});}
  if(a==='release'){if(!confirm('¿El profesional ya puede atender? Se liberará su disponibilidad; las citas modificadas no volverán al horario anterior.'))return;return run(async()=>{cases=await data.absenceRelease(bid,caseId);});}
  if(a==='batch'){view='batch';suggestions=[];return run(async()=>{const planned=[];for(const item of current().items.filter(i=>!i.finished_at&&i.outcome==='pending')){const day=item.original.date>=now().date?item.original.date:now().date;const choices=await data.absenceCandidates(bid,item.id,day);const option=choices.find(x=>x.rank===0&&!planned.some(y=>y.business_id===x.business_id&&y.staff_id===x.staff_id&&y.day===x.day&&y.start_min<x.start_min+x.duration&&x.start_min<y.start_min+y.duration));if(option)planned.push(option);suggestions.push({id:item.id,name:item.client_name,option});}});}
  if(a==='batch_send'){if(!confirm('¿Enviar estas propuestas? El cliente deberá elegir y confirmar.'))return;return run(async()=>{for(const s of suggestions.filter(x=>x.option)){cases=await data.absenceOfferCreate(bid,s.id,[s.option],uuid());await send(current().items.find(x=>x.id===s.id));}await refresh();view='case';});}
  if(a==='options'){const original=item().original;draft={day:original.date>=now().date?original.date:now().date};requestId=uuid();selected=new Map();view='options';return run(find);}
  if(a==='find'){remember();return run(find);}
  if(a==='offer'){const picked=[...selected.values()];return run(async()=>{cases=await data.absenceOfferCreate(bid,itemId,picked,requestId);view='item';await send(item());await refresh();});}
  if(a==='refresh_item')return run(refresh);
  if(a==='manual_options'){view='accept';offer=null;return run(async()=>{offer=await data.absencePublicOffer(item().offer.token);if(offer?.status!=='open'){await refresh();view='item';throw Error('Esta propuesta ya no está vigente. Busca nuevas alternativas.');}});}
  if(a==='manual_choose'){const op=val('abs-option'),method=val('abs-manual-method');if(!op||!method){error='Selecciona la alternativa y el medio de aceptación.';paint();return;}return run(async()=>{await manual('choose',{p_option:op,p_method:method,p_accepted:true});offer=null;view='item';await send(item());await refresh();});}
  if(a==='cancel'){view='cancel';paint();return;}
  if(a==='cancel_confirm')return run(async()=>{await manual('cancel');offer=null;view='item';await send(item());await refresh();});
  if(a==='contact_finish'){const method=val('abs-method');if(!method){error='Selecciona cómo avisaste al cliente.';paint();return;}return run(async()=>{await manual('contact',{p_method:method});await manual('finish');});}
  if(a==='contact'){const method=val('abs-method');if(!method){error='Selecciona cómo avisaste al cliente.';paint();return;}return run(()=>manual('contact',{p_method:method}));}
  if(a==='external'){if(!confirm('¿Confirmas que el cliente aceptó el cambio registrado fuera de esta gestión?'))return;return run(()=>manual('review_external',{p_accepted:true}));}
  if(a==='finish')return run(()=>manual('finish'));
  if(a==='retry_mail')return run(async()=>{await send(item());await refresh();});
 }
 paint();void run(refresh);
}

export function mountAbsenceOffer(data,token,root){
 let offer=null,selection='',busy=false,error='',activeAction='';
 const refresh=async()=>{if(data.absenceLatestToken)token=await data.absenceLatestToken(token)||token;offer=await data.absencePublicOffer(token);if(!offer)throw Error('No se encontró la propuesta. Comunícate con el negocio.');};
 const render=()=>{
  let body='';
  if(!offer)body='<p class="abs-muted">Consultando tu propuesta…</p>';
  else if(offer.status==='confirmed')body='<div class="abs-success">'+ic('check-circle',44)+'<h2>Tu nueva cita está confirmada</h2><p>'+text(offer.appointment.business_name)+' · '+text(offer.appointment.staff_name)+'<br>'+text(day(offer.appointment.date))+' · '+text(time(offer.appointment.start_min))+'</p><p>Conserva tu número de reservación '+text(offer.appointment.reference)+'.</p></div>';
  else if(offer.status==='response')body='<div class="abs-success"><h2>Solicitud recibida</h2><p>El negocio buscará otra alternativa. Tu cita sigue pendiente de resolución.</p></div>';
  else if(offer.status==='expired')body='<h2>Esta propuesta ya no está vigente</h2><p>Contacta al negocio para consultar las opciones actuales.</p>';
  else {const ap=offer.appointment;body='<h1>Elige tu nueva cita</h1><p class="abs-muted">'+text(ap.business_name)+'</p><div class="abs-group"><small>Cita original</small><h3>'+text(ap.service_name)+'</h3><p>'+text(day(ap.date))+' · '+text(time(ap.start_min))+' · '+text(ap.staff_name)+' · '+text(money(ap.price))+'</p></div>'
   +(offer.options.some(x=>!x.available)?'<p class="abs-note">'+ic('info',18)+' La disponibilidad cambió. Selecciona una alternativa que siga libre.</p>':'')
   +'<div class="abs-options">'+offer.options.map(x=>'<label class="abs-option'+(!x.available?' unavailable':'')+'"><input type="radio" name="offer-choice" value="'+text(x.id)+'"'+(selection===x.id?' checked':'')+(!x.available?' disabled':'')+'><span><b>'+text(day(x.day))+' · '+text(time(x.start_min))+'</b><small>'+text(x.staff_name)+' · '+text(x.business_name)+' · '+text(money(x.price))+'</small>'+(!x.available?pill('Ya no disponible','wait'):'')+'</span></label>').join('')+'</div>'
   +btn(busy&&activeAction==='public_accept'?'Confirmando nueva cita…':'Confirmar nueva cita','public_accept','primary',!selection||busy?'disabled':'')+btn('Ninguna opción me conviene','public_other','outline',busy?'disabled':'')+btn('Actualizar disponibilidad','public_refresh','ghost sm',busy?'disabled':'');}
  root.innerHTML='<div class="abs-public"><div class="abs-public-brand">temporu</div><main class="abs-public-main">'+body+(error?'<p class="abs-error" role="alert">'+text(error)+'</p>':'')+'</main></div>';
 };
 async function run(task){if(busy)return;busy=true;error='';render();try{await task();}catch(e){error=e.message||'No se pudo completar.';try{await refresh();selection='';}catch{}}finally{busy=false;render();}}
 root.addEventListener('change',e=>{if(e.target.name==='offer-choice'){selection=e.target.value;render();}});
 root.addEventListener('click',e=>{const b=e.target.closest('[data-absence-action]');if(!b||busy)return;const a=b.dataset.absenceAction;
  activeAction=a;
  if(a==='public_accept'&&selection)void run(async()=>{offer=await data.absenceAccept(token,selection);if(data.sendAppointmentUpdate)await data.sendAppointmentUpdate({token});});
  if(a==='public_other')void run(async()=>{offer=await data.absenceRequestOther(token);});
  if(a==='public_refresh')void run(async()=>{await refresh();selection='';});
 });
 render();void run(refresh);
}
