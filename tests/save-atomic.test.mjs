/**
 * Pruebas del plan atómico. No importa config.js ni se conecta a Supabase.
 * La pequeña base falsa simula filtros, filas afectadas y cambios de otro dispositivo.
 * Ejecutar: node --test tests/save-atomic.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { stateFromRows } from '../app/js/data/map.js';
import { saveExistingBusinessAtomic, buildAtomicOperations, saveSnapshot } from '../app/js/data/sync.js';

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


const noLogo=async()=>{throw Error('No se debe tocar Storage');};
test('sin cambios no hace RPC',async()=>{
 const {state,snapshot}=open(fixture());
 await saveExistingBusinessAtomic({rpc(){throw Error('No debe enviar');}},state,snapshot,noLogo);
});
test('manda un solo RPC con fila original y sin campos de plan',async()=>{
 const {state,snapshot}=open(fixture());
 state.business.name='QA nombre'; state.business.plan='pro'; state.appointments[0].notes='QA nota';
 let calls=0;
 await saveExistingBusinessAtomic({async rpc(name,args){calls++;assert.equal(name,'save_agenda_atomic');
   assert.equal(args.p_business_id,biz);
   const ops=args.p_operations;assert.equal(ops.length,2);assert.deepEqual(ops[0].patch,{name:'QA nombre'});
   assert.equal(ops[1].expected.client_email,'ficticio@example.invalid');assert.deepEqual(ops[1].patch,{notes:'QA nota'});
   return {data:ops.length,error:null};}},state,snapshot,noLogo);
 assert.equal(calls,1);
});
test('IDs nuevos relacionados en un único lote',()=>{
 const {state,snapshot}=open(fixture());
 state.staff.push({id:'staff-temp',name:'QA nuevo',active:true});
 state.blocks.push({id:'block-temp',staffId:'staff-temp',kind:'dia',date:day});
 const ops=buildAtomicOperations(state,snapshot);
 const staff=ops.find(x=>x.table==='staff'); const block=ops.find(x=>x.table==='blocks');
 assert.equal(staff.action,'insert');assert.equal(block.patch.staff_id,staff.id);assert.ok(ops.indexOf(staff)<ops.indexOf(block));
});
test('remoción implícita se rechaza antes del RPC',async()=>{
 const {state,snapshot}=open(fixture());state.appointments=[];
 await assert.rejects(saveExistingBusinessAtomic({rpc(){throw Error('No debe enviar');}},state,snapshot,noLogo),/No se pueden borrar/);
});
