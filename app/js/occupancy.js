// Capacity in staff-minutes, based on the current schedule, not historical attendance.
import {addDays} from './util.js?v=4eeeb7f0e3';
import {activeStaff,daySchedule} from './availability.js?v=1e4c457e45';
import {hhmmToMin} from './data/map.js?v=e97f2cf2c3';
const minutes=x=>hhmmToMin(x)??NaN;
const totals=()=>({availableMinutes:0,reservedMinutes:0,freeMinutes:0});
function add(target,source){for(const key of Object.keys(totals()))target[key]+=source[key];}
function intervals(rows,lo,hi){
  const sorted=rows.map(([a,b])=>[Math.max(lo,a),Math.min(hi,b)]).filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&a<b).sort((a,b)=>a[0]-b[0]);
  const out=[];
  for(const [a,b] of sorted){const last=out.at(-1);if(last&&a<=last[1])last[1]=Math.max(last[1],b);else out.push([a,b]);}
  return out;
}
function gaps(blocks,lo,hi){
  const out=[];let p=lo;
  for(const [a,b] of intervals(blocks,lo,hi)){if(a>p)out.push([p,a]);p=b;}
  if(p<hi)out.push([p,hi]);return out;
}
const length=rows=>rows.reduce((n,[a,b])=>n+b-a,0);
export function plannedOccupancy(state,today,staff,service){
  if(service)return null;
  const from=addDays(today,1),to=addDays(today,7);
  const result={from,to,...totals(),byDay:Array.from({length:7},(_,i)=>({id:addDays(from,i),label:addDays(from,i),...totals()})),byStaff:[]};
  for(const person of activeStaff(state).filter(p=>!staff||p.id===staff)){
    const row={id:person.id,label:person.name,...totals()};result.byStaff.push(row);
    for(const day of result.byDay){
      const date=day.id,s=daySchedule(state.business,date);if(s.closed)continue;
      const lo=minutes(s.open),hi=minutes(s.close);
      if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<0||hi>1440||lo>=hi)continue;
      const blocks=(state.blocks||[]).filter(b=>!b.example&&(b.staffId==='all'||b.staffId===person.id)&&(b.kind==='comida'||b.date===date));
      const free=gaps(blocks.filter(b=>['dia','comida','horas'].includes(b.kind)).map(b=>b.kind==='dia'?[lo,hi]:[minutes(b.from),minutes(b.to)]),lo,hi);
      const bookings=(state.appointments||[]).filter(a=>!a.example&&a.status==='confirmada'&&a.date===date&&a.staffId===person.id).map(a=>[minutes(a.start),minutes(a.end)]);
      const availableMinutes=length(free),reservedMinutes=free.reduce((n,[a,b])=>n+length(intervals(bookings,a,b)),0);
      const v={availableMinutes,reservedMinutes,freeMinutes:availableMinutes-reservedMinutes};
      add(row,v);add(day,v);add(result,v);
    }
  }
  return result;
}
