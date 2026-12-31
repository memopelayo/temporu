// Enrutamiento por membresía de servidor; nunca por metadata de usuario ni URL sola.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function memberships(raw) {
  if (!Array.isArray(raw)) throw new Error('No se pudo verificar el acceso al negocio.');
  const seen = new Set();
  return raw.map(row => {
    if (!row || !UUID.test(row.id) || typeof row.slug !== 'string' || typeof row.name !== 'string' ||
      !['owner','admin'].includes(row.role) || typeof row.suspended !== 'boolean' || seen.has(row.id))
      throw new Error('No se pudo verificar el acceso al negocio.');
    seen.add(row.id);
    return {id:row.id,slug:row.slug,name:row.name,role:row.role,suspended:row.suspended};
  });
}
export function chooseMembership(raw, requested, hasInvites=false) {
  const list=memberships(raw);
  if (requested) {
    const matches=list.filter(row=>row.slug===requested || row.id===requested);
    if (matches.length!==1) return {kind:'select',list,unavailable:true};
    const member=matches[0];
    return member.suspended ? {kind:'select',list,unavailable:true} : {kind:member.role,member};
  }
  const active=list.filter(row=>!row.suspended);
  if (active.length===1 && !hasInvites && list.length===1) return {kind:active[0].role,member:active[0]};
  return {kind:'select',list,unavailable:false};
}
export function effectivePermissions(raw) {
  if (!raw || raw.suspended!==false || !Array.isArray(raw.permissions)) return new Set();
  return new Set(raw.permissions.filter(p=>p && typeof p.key==='string' && p.effective===true).map(p=>p.key));
}
// Strict projection for the agenda currently implemented. No financial, contact,
// management-code or private-note fields are copied to the renderer.
export function agendaProjection(raw,bid,date) {
  if (!raw || !raw.business || raw.business.id!==bid || typeof raw.business.read_only!=='boolean') throw new Error('No se pudo verificar esta agenda.');
  const b=raw.business;
  const arrays=['appointments','staff','blocks'];
  if (arrays.some(k=>!Array.isArray(raw[k]))) throw new Error('No se pudo abrir esta agenda.');
  return {
    business:{id:b.id,name:b.name,giro_id:b.giro_id,read_only:b.read_only,hours:Array.isArray(b.hours)?b.hours.map(h=>({dow:h.dow,closed:h.closed===true,open:h.open,close:h.close})):[]},
    appointments:raw.appointments.filter(a=>a.date===date).map(a=>({
      id:a.id,client_name:a.client_name,staff_id:a.staff_id,staff_name:a.staff_name,service_name:a.service_name,
      date:a.date,start_min:a.start_min,end_min:a.end_min,duration_min:a.duration_min,status:a.status,source:a.source,
      example:a.example===true,updated_at:a.updated_at,
    })),
    services:Array.isArray(raw.services)?raw.services.map(s=>({id:s.id,name:s.name,duration_min:s.duration_min,active:s.active===true})):[],
    staff:raw.staff.map(s=>({id:s.id,name:s.name,active:s.active===true,color:s.color,weekly_hours:s.weekly_hours??null})),
    blocks:raw.blocks.filter(b=>b.date===date || b.date==null).map(b=>({id:b.id,staff_id:b.staff_id,kind:b.kind,date:b.date,start_min:b.start_min,end_min:b.end_min})),
  };
}
export function mayCancel(permissionSet,agenda,appointment) {
  return Boolean(permissionSet.has('agenda.view') && permissionSet.has('agenda.manage') &&
    agenda && agenda.business.read_only===false && appointment && appointment.status==='confirmada' &&
    UUID.test(appointment.id) && typeof appointment.updated_at==='string' && appointment.updated_at);
}

export function mayBook(perms,agenda) {
  return Boolean(agenda && !agenda.business.read_only &&
    ['agenda.view','agenda.manage','clients.manage'].every(k=>perms.has(k)));
}
export function mayReschedule(perms,agenda,appointment) {
  return mayCancel(perms,agenda,appointment) && Number.isInteger(appointment.duration_min) && appointment.duration_min>0;
}
