/** Horario, huecos, bloqueos y citas. La hora de fin no se teclea: se calcula. */

import { addMinutes, hhmm, minutes, parseISO, rangesOverlap, todayISO } from './util.js?v=4eeeb7f0e3';

export function activeStaff(state) {
  return (state.staff || []).filter((s) => s.active !== false);
}

export function activeServices(state) {
  return (state.services || []).filter((s) => s.active !== false);
}

export function daySchedule(business, dateISO) {
  const row = (business.hours || []).find((x) => x.dow === parseISO(dateISO).getDay());
  if (!row || row.closed) return { closed: true };
  const openMin = minutes(row.open);
  const closeMin = minutes(row.close);
  if (closeMin <= openMin) return { closed: true };
  return { closed: false, open: row.open, close: row.close, openMin, closeMin };
}

export function professionalHoursAllow(hours, dateISO, start, end) {
  if (hours == null) return true;
  if (!Array.isArray(hours)) return false;
  const row = hours.find(h => h.dow === parseISO(dateISO).getDay());
  return Boolean(row && !row.closed && minutes(row.open) <= start && end <= minutes(row.close));
}

export function blockCovers(block, dateISO, staffId, start, end) {
  if (block.staffId !== 'all' && block.staffId !== staffId) return false;
  if (block.kind === 'comida') {
    if (!block.from || !block.to) return false;
    return rangesOverlap(start, end, block.from, block.to);
  }
  if (block.date !== dateISO) return false;
  if (block.kind === 'dia') return true;
  if (!block.from || !block.to) return false;
  return rangesOverlap(start, end, block.from, block.to);
}

function appointmentHits(appt, dateISO, staffId, start, end, ignoreId) {
  if (!appt || appt.id === ignoreId) return false;
  if (appt.status === 'cancelada') return false;
  if (appt.date !== dateISO || appt.staffId !== staffId) return false;
  return rangesOverlap(start, end, appt.start, appt.end);
}

/** Libre si cabe completo dentro del horario y no choca con bloqueos ni citas (incluye sin cita). */
export function staffFree(state, staffId, dateISO, start, durationMin, ignoreId) {
  const sched = daySchedule(state.business, dateISO);
  if (sched.closed) return false;
  const end = addMinutes(start, durationMin);
  const s = minutes(start);
  const e = minutes(end);
  if (s < sched.openMin || e > sched.closeMin || e <= s) return false;
  const person = staffById(state, staffId);
  if (!person || person.active === false || !professionalHoursAllow(person.weeklyHours, dateISO, s, e)) return false;
  for (const b of state.blocks || []) {
    if (blockCovers(b, dateISO, staffId, start, end)) return false;
  }
  for (const a of state.appointments || []) {
    if (appointmentHits(a, dateISO, staffId, start, end, ignoreId)) return false;
  }
  return true;
}

export function exceptionalOwnerStaff(state,staffId,date,start,duration){
 const s=minutes(start),e=s+duration,sched=daySchedule(state.business,date);
 if(!Number.isInteger(s)||s<0||s>=1440||!Number.isInteger(duration)||duration<1||duration>480||e>1440||(!sched.closed&&s>=sched.openMin&&e<=sched.closeMin))return null;
 const end=hhmm(e);
 return activeStaff(state).find(p=>(staffId==='any'||p.id===staffId)&&professionalHoursAllow(p.weeklyHours,date,s,e)&&!(state.blocks||[]).some(b=>blockCovers(b,date,p.id,start,end))&&!(state.appointments||[]).some(a=>appointmentHits(a,date,p.id,start,end,null)))?.id||null;
}
export function isPastSlot(dateISO, start, now) {
  now = now || new Date();
  const today = todayISO(now);
  if (dateISO < today) return true;
  if (dateISO > today) return false;
  return minutes(start) <= now.getHours() * 60 + now.getMinutes();
}

export function freeSlots(state, staffId, dateISO, durationMin, ignoreId, now) {
  const sched = daySchedule(state.business, dateISO);
  if (sched.closed) return [];
  const people = staffId === 'any'
    ? activeStaff(state)
    : activeStaff(state).filter((s) => s.id === staffId);
  const out = [];
  for (let t = sched.openMin; t + durationMin <= sched.closeMin; t += 15) {
    const start = hhmm(t);
    const end = addMinutes(start, durationMin);
    // Una hora que ya pasó no se ofrece. La reserva y el reagendado no la muestran.
    if (isPastSlot(dateISO, start, now)) continue;
    const who = people.find((p) => staffFree(state, p.id, dateISO, start, durationMin, ignoreId));
    out.push({ start, end, free: !!who, past: false, staffId: who ? who.id : null });
  }
  return out;
}

export function assignStaff(state, staffId, dateISO, start, durationMin, ignoreId) {
  if (staffId && staffId !== 'any') {
    return staffFree(state, staffId, dateISO, start, durationMin, ignoreId) ? staffId : null;
  }
  const who = activeStaff(state).find((p) => staffFree(state, p.id, dateISO, start, durationMin, ignoreId));
  return who ? who.id : null;
}

/** Primer hueco de hoy para alguien que llegó sin cita. */
export function nextWalkin(state, staffId, durationMin, now) {
  now = now || new Date();
  const dateISO = todayISO(now);
  const sched = daySchedule(state.business, dateISO);
  if (sched.closed) return null;
  let t = now.getHours() * 60 + now.getMinutes();
  if (t < sched.openMin) t = sched.openMin;
  if (t % 5) t = Math.ceil(t / 5) * 5;
  const people = staffId === 'any'
    ? activeStaff(state)
    : activeStaff(state).filter((s) => s.id === staffId);
  while (t + durationMin <= sched.closeMin) {
    const start = hhmm(t);
    const who = people.find((p) => staffFree(state, p.id, dateISO, start, durationMin, null));
    if (who) return { date: dateISO, start, end: addMinutes(start, durationMin), staffId: who.id };
    t += 5;
  }
  return null;
}

export function canChange(appt, cancelHours, now) {
  if (!appt || appt.status === 'cancelada') return false;
  now = now || new Date();
  const start = parseISO(appt.date);
  const [h, m] = String(appt.start || '0:0').split(':').map(Number);
  start.setHours(h || 0, m || 0, 0, 0);
  return start.getTime() - now.getTime() >= (Number(cancelHours) || 0) * 3600000;
}

export function serviceById(state, id) {
  return (state.services || []).find((s) => s.id === id) || null;
}

export function staffById(state, id) {
  return (state.staff || []).find((s) => s.id === id) || null;
}

export function durationFor(state, serviceId, fallback) {
  const s = serviceById(state, serviceId);
  if (s && s.durationMin) return s.durationMin;
  return fallback || 45;
}

