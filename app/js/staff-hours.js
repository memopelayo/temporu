import {esc,DOW_L,cap,minutes} from './util.js?v=4eeeb7f0e3';
const days=[1,2,3,4,5,6,0];
export function weekForEditor(hours){
 return days.map(dow=>{const h=(hours||[]).find(x=>x.dow===dow);return {dow,closed:!h||Boolean(h.closed),open:h?.open||'09:00',close:h?.close||'18:00'};});
}
export function staffHoursEditor(hours,base){
 const rows=weekForEditor(hours??base);
 return '<div class="form"><label><input type="checkbox" id="staff-inherit" '+(hours==null?'checked':'')+'> Usar horario y descansos de la sucursal</label><div id="staff-week" '+(hours==null?'hidden':'')+'>'+rows.map(h=>'<div class="hcard" style="margin:8px 0"><label><input type="checkbox" data-staff-rest="'+h.dow+'" '+(h.closed?'checked':'')+'> '+esc(cap(DOW_L[h.dow]))+' · descanso</label><div class="f2" data-staff-time="'+h.dow+'" '+(h.closed?'hidden':'')+'><div class="f"><label>Entrada</label><div class="inp"><input type="time" id="sh-open-'+h.dow+'" value="'+esc(h.open)+'"></div></div><div class="f"><label>Salida</label><div class="inp"><input type="time" id="sh-close-'+h.dow+'" value="'+esc(h.close==='24:00'?'23:59':h.close)+'" '+(h.close==='24:00'?'data-midnight':'')+'></div></div></div></div>').join('')+'</div></div>';
}
export function changeStaffHoursEditor(root,el){
 if(el.hasAttribute('data-midnight'))el.removeAttribute('data-midnight');
 if(el.id==='staff-inherit'){root.querySelector('#staff-week').hidden=el.checked;return;}
 if(el.hasAttribute('data-staff-rest'))root.querySelector('[data-staff-time="'+el.dataset.staffRest+'"]').hidden=el.checked;
}
export function readStaffHours(root){
 if(root.querySelector('#staff-inherit').checked)return null;
 return days.map(dow=>{
  const closed=root.querySelector('[data-staff-rest="'+dow+'"]').checked,open=root.querySelector('#sh-open-'+dow).value,closeInput=root.querySelector('#sh-close-'+dow),close=closeInput.hasAttribute('data-midnight')?'24:00':closeInput.value;
  if(!closed&&(!open||!close||minutes(close)<=minutes(open)))throw Error('Revisa el horario del '+DOW_L[dow]+'.');
  return {dow,closed,open:open||'09:00',close:close||'18:00'};
 });
}
export async function saveWeeklyHours(data,bid,id,expected,hours,confirmChange=globalThis.confirm){
 let r=await data.staffWeeklyHoursSave({bid,id,expected,hours,confirm:false});
 if(!r?.saved&&r?.affected>0){
  if(!confirmChange('Este cambio afecta '+r.affected+' cita(s) confirmada(s). ¿Guardar y enviar el enlace para reagendar?'))return null;
  r=await data.staffWeeklyHoursSave({bid,id,expected,hours,confirm:true});
 }
 if(!r?.saved)throw Error('No se confirmó el cambio. Actualiza antes de intentar otra vez.');
 return r;
}
