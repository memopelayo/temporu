/** Datos claramente ficticios para probar la agenda en el aparato. */

import { activeServices, activeStaff } from './availability.js?v=1e4c457e45';
import { addDays, addMinutes, todayISO, uid, uniqueCode, makeReferenceCode } from './util.js?v=4eeeb7f0e3';

const FAKE = [
  { name: 'Ejemplo Ramírez', whatsapp: '2220001111', notes: 'Dato ficticio. Le gusta el mismo servicio de siempre.', freq: 3, lastDays: 40 },
  { name: 'Prueba López', whatsapp: '2220002222', notes: 'Dato ficticio. Viene acompañada a veces.', freq: 4, lastDays: 10 },
  { name: 'Muestra Hernández', whatsapp: '2220003333', notes: 'Dato ficticio. Pide el horario de la tarde.', freq: 3, lastDays: 28 },
  { name: 'Demo Castillo', whatsapp: '2220004444', notes: 'Dato ficticio. No es una persona real.', freq: 5, lastDays: 8 },
  { name: 'Ficticio Morales', whatsapp: '2220005555', notes: 'Dato ficticio. Sirve para ver el historial.', freq: 3, lastDays: 50 },
];

function fits(state, staffId, date, start, dur) {
  const end = addMinutes(start, dur);
  return !(state.appointments || []).some((a) => {
    if (a.status === 'cancelada' || a.date !== date || a.staffId !== staffId) return false;
    return start < a.end && a.start < end;
  });
}

export function loadExample(state, giro) {
  const staff = activeStaff(state);
  const services = activeServices(state);
  if (!staff.length || !services.length) {
    return { ok: false, reason: 'Primero deja al menos un servicio y una persona en el equipo.' };
  }
  state.clients = (state.clients || []).filter((c) => !c.example);
  state.appointments = (state.appointments || []).filter((a) => !a.example);
  state.blocks = (state.blocks || []).filter((b) => !b.example);

  const today = todayISO();
  const codes = new Set((state.appointments || []).map((a) => a.code));
  const who = staff[0];
  const svc = services[0];
  const svc2 = services[1] || services[0];

  FAKE.forEach((f, i) => {
    const client = {
      id: uid('cli'),
      name: f.name,
      whatsapp: f.whatsapp,
      notes: f.notes,
      freqWeeks: f.freq || giro.returnWeeks,
      example: true,
      createdAt: new Date().toISOString(),
    };
    state.clients.push(client);
    const pastDate = addDays(today, -f.lastDays);
    const pastSvc = i % 2 ? svc2 : svc;
    state.appointments.push({
      id: uid('cit'),
      code: uniqueCode(codes), referenceCode: makeReferenceCode(),
      clientId: client.id,
      clientName: client.name,
      whatsapp: client.whatsapp,
      staffId: who.id,
      staffName: who.name,
      serviceId: pastSvc.id,
      serviceName: pastSvc.name,
      date: pastDate,
      start: '11:00',
      end: addMinutes('11:00', pastSvc.durationMin),
      durationMin: pastSvc.durationMin,
      price: pastSvc.price,
      status: 'confirmada',
      source: 'local',
      notes: '',
      example: true,
      createdAt: new Date().toISOString(),
    });
    codes.add(state.appointments[state.appointments.length - 1].code);
  });

  const upcoming = [
    { offset: 1, start: '11:00', service: svc, client: state.clients[1] },
    { offset: 1, start: '16:30', service: svc2, client: state.clients[3] },
    { offset: 2, start: '12:00', service: svc, client: state.clients[0] },
  ];
  upcoming.forEach((u) => {
    const date = addDays(today, u.offset);
    if (!fits(state, who.id, date, u.start, u.service.durationMin)) return;
    const code = uniqueCode(codes);
    codes.add(code);
    state.appointments.push({
      id: uid('cit'),
      code, referenceCode: makeReferenceCode(),
      clientId: u.client.id,
      clientName: u.client.name,
      whatsapp: u.client.whatsapp,
      staffId: who.id,
      staffName: who.name,
      serviceId: u.service.id,
      serviceName: u.service.name,
      date,
      start: u.start,
      end: addMinutes(u.start, u.service.durationMin),
      durationMin: u.service.durationMin,
      price: u.service.price,
      status: 'confirmada',
      source: 'linea',
      notes: 'Cita de ejemplo, no es real.',
      example: true,
      createdAt: new Date().toISOString(),
    });
  });

  const spot = giro.examplePlace;
  if (spot && (state.business.lat == null || state.business.lng == null)) {
    state.business.address = spot.address;
    state.business.lat = spot.lat;
    state.business.lng = spot.lng;
  }
  state.blocks.push({
    id: uid('blk'),
    staffId: 'all',
    kind: 'comida',
    from: '14:00',
    to: '15:00',
    label: 'Comida',
    example: true,
  });
  state.exampleLoaded = true;
  return { ok: true };
}

export function wipeOperations(state) {
  state.clients = [];
  state.appointments = [];
  state.blocks = [];
  state.exampleLoaded = false;
}
