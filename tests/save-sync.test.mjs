/**
 * Regresiones del guardado. No importa config.js ni se conecta a Supabase.
 * La pequeña base falsa simula filtros, filas afectadas y cambios de otro dispositivo.
 * Ejecutar: node --test tests/save-sync.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { stateFromRows } from '../app/js/data/map.js';
import { saveExistingBusiness, saveSnapshot } from '../app/js/data/sync.js';

const clone = (value) => JSON.parse(JSON.stringify(value));
const uuid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const biz = uuid(1);
const worker = uuid(2);
const svc = uuid(3);
const customer = uuid(4);
const appointment = uuid(5);
const block = uuid(6);
const newCustomer = uuid(7);
const newAppointment = uuid(8);
const newBlock = uuid(9);
const day = '2030-01-15';

function fixture() {
  return {
    businesses: [{ id: biz, name: 'Negocio ficticio', slug: 'prueba', giro_id: 'barberia',
      address: '', lat: null, lng: null, whatsapp: '', hours: [], cancel_hours: 2,
      plan: 'barberia', plan_status: 'activo', plan_expires_at: null, brand_color: null,
      logo_path: null, example_loaded: false }],
    staff: [{ id: worker, business_id: biz, name: 'Persona A', role: 'Barbero', color: null, active: true }],
    services: [{ id: svc, business_id: biz, name: 'Servicio A', category: 'Corte', duration_min: 30,
      price_mxn: 100, icon: null, note: '', active: true }],
    clients: [{ id: customer, business_id: biz, name: 'Cliente A', whatsapp: '0000000001',
      notes: '', freq_weeks: null, example: false }],
    appointments: [{ id: appointment, business_id: biz, code: 'ABCDEF234567',
      client_id: customer, client_name: 'Cliente A', whatsapp: '0000000001', staff_id: worker,
      staff_name: 'Persona A', service_id: svc, service_name: 'Servicio A', date: day,
      start_min: 600, end_min: 630, duration_min: 30, price_mxn: 100,
      status: 'confirmada', source: 'linea', notes: '', reminder_sent_at: null, example: false,
      client_email: 'ficticio@example.invalid', confirmation_email_sent_at: '2030-01-14T12:00:00Z' }],
    blocks: [{ id: block, business_id: biz, staff_id: null, kind: 'comida',
      block_date: null, start_min: 840, end_min: 900, example: false }],
  };
}

function open(serverRows) {
  // Una respuesta JSON de Supabase no comparte referencias con el servidor.
  const rows = clone(serverRows);
  const state = stateFromRows(rows.businesses[0], rows.staff, rows.services, rows.clients, rows.appointments, rows.blocks, null);
  return { state, snapshot: saveSnapshot(state, rows) };
}

function fakeClient(rows) {
  const writes = [];
  let seq = 100;
  function from(table) {
    let type, payload, single = false;
    const filters = [];
    const query = {
      update(patch) { type = 'update'; payload = clone(patch); return query; },
      insert(row) { type = 'insert'; payload = clone(row); return query; },
      delete() { type = 'delete'; return query; },
      eq(key, value) {
        filters.push((row) => typeof row[key] === 'object' && row[key] !== null
          ? JSON.stringify(row[key]) === value : row[key] === value);
        return query;
      },
      is(key, value) { filters.push((row) => row[key] === value); return query; },
      select(fields) { assert.equal(fields, 'id'); return query; },
      single() { single = true; return query; },
      then(resolve, reject) {
        try {
          const found = rows[table].filter((row) => filters.every((f) => f(row)));
          writes.push({ table, type, ids: type === 'insert' ? [] : found.map((r) => r.id), payload });
          let result;
          if (type === 'insert') {
            const row = Object.assign({ id: uuid(seq++) }, payload);
            rows[table].push(row);
            result = { data: single ? { id: row.id } : [{ id: row.id }], error: null };
          } else {
            if (type === 'update') found.forEach((row) => Object.assign(row, payload));
            if (type === 'delete') rows[table] = rows[table].filter((row) => !found.includes(row));
            result = { data: found.map((r) => ({ id: r.id })), error: null };
          }
          return Promise.resolve(result).then(resolve, reject);
        } catch (error) { return Promise.reject(error).then(resolve, reject); }
      },
    };
    return query;
  }
  return { from, writes };
}

function remoteBook(rows) {
  rows.clients.push({ ...rows.clients[0], id: newCustomer, name: 'Cliente remoto', whatsapp: '0000000002' });
  rows.appointments.push({ ...rows.appointments[0], id: newAppointment, client_id: newCustomer,
    code: 'BBCDEF234567', client_name: 'Cliente remoto', whatsapp: '0000000002',
    start_min: 660, end_min: 690 });
}

const noLogo = () => { throw new Error('No se esperaba tocar el logo'); };

test('sin cambios: no manda escrituras ni elimina una cita que llegó después de abrir', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  remoteBook(rows);
  await saveExistingBusiness(client, state, snapshot, noLogo);
  assert.equal(rows.appointments.length, 2);
  assert.equal(rows.clients.length, 2);
  assert.deepEqual(client.writes, []);
});

test('guardar ajustes conserva una reserva y sus datos creados desde otro dispositivo', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  remoteBook(rows);
  const booking = clone(rows.appointments[1]);
  state.business.name = 'Nombre modificado';
  await saveExistingBusiness(client, state, snapshot, noLogo);
  assert.deepEqual(rows.appointments[1], booking);
  assert.equal(rows.clients.length, 2);
  assert.deepEqual(client.writes.map((w) => [w.table, w.type, w.payload]), [['businesses', 'update', { name: 'Nombre modificado' }]]);
});

test('no deshace una cancelación remota al guardar notas de un cliente', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  rows.appointments[0].status = 'cancelada';
  state.clients[0].notes = 'Nota nueva';
  await saveExistingBusiness(client, state, snapshot, noLogo);
  assert.equal(rows.appointments[0].status, 'cancelada');
  assert.equal(rows.clients[0].notes, 'Nota nueva');
  assert.deepEqual(client.writes.map((w) => w.table), ['clients']);
});

test('respeta un cambio de horario remoto si el dueño cambia un servicio', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  Object.assign(rows.appointments[0], { start_min: 690, end_min: 720 });
  state.services[0].price = 150;
  await saveExistingBusiness(client, state, snapshot, noLogo);
  assert.equal(rows.appointments[0].start_min, 690);
  assert.equal(rows.appointments[0].price_mxn, 100);
  assert.equal(rows.services[0].price_mxn, 150);
});

test('no sobrescribe la misma cita si su horario cambió mientras el dueño la editaba', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  Object.assign(rows.appointments[0], { start_min: 690, end_min: 720 });
  state.appointments[0].start = '13:00'; state.appointments[0].end = '13:30';
  await assert.rejects(saveExistingBusiness(client, state, snapshot, noLogo), /otro dispositivo/);
  assert.equal(rows.appointments[0].start_min, 690);
  assert.equal(rows.appointments[0].end_min, 720);
});

test('no cambia el horario de una cita cancelada en el otro dispositivo', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  rows.appointments[0].status = 'cancelada';
  state.appointments[0].start = '13:00'; state.appointments[0].end = '13:30';
  await assert.rejects(saveExistingBusiness(client, state, snapshot, noLogo), /otro dispositivo/);
  assert.equal(rows.appointments[0].status, 'cancelada');
  assert.equal(rows.appointments[0].start_min, 600);
});

test('cancelar una cita conserva registro y su código, sin borrar citas nuevas', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  remoteBook(rows);
  state.appointments[0].status = 'cancelada';
  await saveExistingBusiness(client, state, snapshot, noLogo);
  assert.equal(rows.appointments.length, 2);
  assert.equal(rows.appointments[0].code, 'ABCDEF234567');
  assert.deepEqual(client.writes[0].payload, { status: 'cancelada' });
});

test('crea cliente y cita en orden, traduciendo el id temporal sin tocar otras citas', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  remoteBook(rows);
  state.clients.push({ id: 'cli_temp', name: 'Cliente nuevo', whatsapp: '0000000003', notes: '', freqWeeks: 3 });
  state.appointments.push({ ...state.appointments[0], id: 'cit_temp', code: 'CBCDEF234567',
    clientId: 'cli_temp', clientName: 'Cliente nuevo', whatsapp: '0000000003', start: '15:00', end: '15:30' });
  await saveExistingBusiness(client, state, snapshot, noLogo);
  const made = rows.appointments.find((r) => r.code === 'CBCDEF234567');
  assert.equal(made.client_id, rows.clients.find((r) => r.name === 'Cliente nuevo').id);
  assert.equal(rows.appointments.length, 3);
  assert.equal(rows.clients.length, 3);
  assert.deepEqual(client.writes.map((w) => [w.table, w.type]), [['clients', 'insert'], ['appointments', 'insert']]);
});

test('quitar un bloqueo elimina solo su id explícito y conserva un bloqueo nuevo', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  rows.blocks.push({ ...rows.blocks[0], id: newBlock, start_min: 900, end_min: 930 });
  state.blocks = [];
  await saveExistingBusiness(client, state, snapshot, noLogo, { deleteBlockId: block });
  assert.deepEqual(rows.blocks.map((r) => r.id), [newBlock]);
  assert.deepEqual(client.writes.map((w) => [w.table, w.type, w.ids]), [['blocks', 'delete', [block]]]);
});

test('un bloqueo ausente sin intención explícita no se borra', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  state.blocks = [];
  await assert.rejects(saveExistingBusiness(client, state, snapshot, noLogo), /No se pueden borrar/);
  assert.equal(rows.blocks.length, 1);
  assert.deepEqual(client.writes, []);
});

test('un bloqueo que cambió en otro dispositivo no se borra', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  rows.blocks[0].end_min = 960;
  state.blocks = [];
  await assert.rejects(saveExistingBusiness(client, state, snapshot, noLogo, { deleteBlockId: block }), /otro dispositivo/);
  assert.equal(rows.blocks.length, 1);
});

test('si faltan clientes o citas de la copia, rechaza ANTES de escribir cambios', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  state.business.name = 'No debe guardarse';
  state.appointments = [];
  state.clients = [];
  await assert.rejects(saveExistingBusiness(client, state, snapshot, noLogo), /No se pueden borrar/);
  assert.equal(rows.appointments.length, 1);
  assert.equal(rows.businesses[0].name, 'Negocio ficticio');
  assert.deepEqual(client.writes, []);
});

test('un guardado normal no revierte el cambio de plan del instalador', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  Object.assign(rows.businesses[0], { plan: 'pro', plan_status: 'consulta' });
  state.business.brandColor = '#abcdef';
  await saveExistingBusiness(client, state, snapshot, noLogo);
  assert.equal(rows.businesses[0].plan, 'pro');
  assert.equal(rows.businesses[0].plan_status, 'consulta');
  assert.equal(rows.businesses[0].brand_color, '#abcdef');
});

test('guardar con un id de cita ajeno a la copia falla sin escrituras', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  state.appointments.push({ ...state.appointments[0], id: newAppointment });
  await assert.rejects(saveExistingBusiness(client, state, snapshot, noLogo), /otro dispositivo/);
  assert.deepEqual(client.writes, []);
});

test('editar una cita no borra correo ni marca de envío existentes', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  state.appointments[0].notes = 'Nota del panel';
  await saveExistingBusiness(client, state, snapshot, noLogo);
  assert.equal(rows.appointments[0].client_email, 'ficticio@example.invalid');
  assert.equal(rows.appointments[0].confirmation_email_sent_at, '2030-01-14T12:00:00Z');
  assert.deepEqual(client.writes[0].payload, { notes: 'Nota del panel' });
});

test('agregar un profesional y un bloqueo usa el id nuevo en la relación', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  state.staff.push({ id: 'stf_temp', name: 'Profesional nuevo', role: 'Barbero', color: null, active: true });
  state.blocks.push({ id: 'blk_temp', staffId: 'stf_temp', kind: 'dia', date: '2030-01-16' });
  await saveExistingBusiness(client, state, snapshot, noLogo);
  const person = rows.staff.find((r) => r.name === 'Profesional nuevo');
  assert.equal(rows.blocks[1].staff_id, person.id);
});

test('desactivar un profesional conserva sus citas históricas', async () => {
  const rows = fixture(); const { state, snapshot } = open(rows); const client = fakeClient(rows);
  state.staff[0].active = false;
  await saveExistingBusiness(client, state, snapshot, noLogo);
  assert.equal(rows.staff[0].active, false);
  assert.equal(rows.appointments[0].staff_id, worker);
  assert.deepEqual(client.writes.map((w) => w.table), ['staff']);
});

test('guardar horario general nuevo no elimina reservas ni servicios', async () => {
  const rows = fixture(); rows.businesses[0].hours = [{ dow: 2, closed: false, open: '09:00', close: '18:00' }];
  const { state, snapshot } = open(rows); const client = fakeClient(rows);
  state.business.hours[0].close = '19:00';
  await saveExistingBusiness(client, state, snapshot, noLogo);
  assert.equal(rows.businesses[0].hours[0].close, '19:00');
  assert.equal(rows.appointments.length, 1);
  assert.deepEqual(client.writes.map((w) => w.table), ['businesses']);
});

test('una versión modificada en servidor impide sobrescribir la misma cita', async () => {
  const rows = fixture();
  rows.appointments[0].updated_at = '2030-01-14T12:00:00Z';
  const { state, snapshot } = open(rows); const client = fakeClient(rows);
  rows.appointments[0].notes = 'Nota remota';
  rows.appointments[0].updated_at = '2030-01-14T13:00:00Z';
  state.appointments[0].notes = 'Nota local';
  await assert.rejects(saveExistingBusiness(client, state, snapshot, noLogo), /otro dispositivo/);
  assert.equal(rows.appointments[0].notes, 'Nota remota');
});

test('correo nuevo guardado y otros datos de envío intactos',async()=>{
 const rows=fixture();const {state,snapshot}=open(rows);const client=fakeClient(rows);
 state.appointments[0].clientEmail='nuevo@example.invalid';
 await saveExistingBusiness(client,state,snapshot,noLogo);
 assert.equal(rows.appointments[0].client_email,'nuevo@example.invalid');
 assert.equal(rows.appointments[0].confirmation_email_sent_at,'2030-01-14T12:00:00Z');
 assert.deepEqual(client.writes[0].payload,{client_email:'nuevo@example.invalid'});
});
