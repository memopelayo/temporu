// Shared visual lifecycle for Solo, Team and Pro. A past time is not attendance.
import { cityClock } from './team/agenda-editor.js?v=20261229a2';
function endMinute(end) {
  if (Number.isInteger(end)) return end>=0&&end<=1440?end:null;
  if (typeof end!=='string'||!/^\d{2}:\d{2}$/.test(end)) return null;
  const [h,m]=end.split(':').map(Number);
  return (h<24&&m<60||h===24&&m===0)?h*60+m:null;
}
export function appointmentTimeEnded(date,end,status,now=cityClock()) {
  const minute=endMinute(end);
  return status!=='cancelada'&&typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&minute!==null
    &&(date<now.date||date===now.date&&minute<=now.minute);
}
export function appointmentTimeAttributes(date,end,status,now=cityClock()) {
  const minute=endMinute(end);
  if(status==='cancelada'||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||minute===null)return '';
  return ' data-agenda-date="'+date+'" data-agenda-end="'+minute+'" data-agenda-ended="'+appointmentTimeEnded(date,minute,status,now)+'"';
}
export function refreshElapsedCards(root,now=cityClock()) {
  for(const el of root?.querySelectorAll('[data-agenda-date][data-agenda-end]')||[]){
    const ended=appointmentTimeEnded(el.dataset.agendaDate,Number(el.dataset.agendaEnd),'confirmada',now);
    el.dataset.agendaEnded=String(ended);
  }
}
