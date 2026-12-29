/**
 * Guardado de una agenda que ya existe en Supabase.
 * La copia que abrió el dueño sirve para saber qué cambió en el panel, no
 * para decidir qué datos existen en el servidor. Una cita nueva en línea
 * puede no estar en esa copia; no se debe tocar ni borrar por ello.
 */
import { makeCode } from '../util.js?v=4eeeb7f0e3';
import {
  appointmentToRow, blockToRow, businessPatch, clientToRow, isUuid,
  publicErrorMessage, serviceToRow, staffToRow,
} from './map.js?v=9635d3b3b8';

const TABLES = ['staff', 'services', 'clients', 'appointments', 'blocks'];
const APPT_FIELDS = ['date', 'start_min', 'end_min', 'duration_min', 'staff_id', 'service_id', 'client_id', 'status'];
// No incluir nombres, teléfonos, notas ni direcciones anteriores en filtros de URL.
const PRIVATE_FIELDS = new Set(['name', 'client_name', 'whatsapp', 'client_email', 'notes', 'note', 'address', 'lat', 'lng', 'staff_name', 'service_name']);

function fail(error) {
  const err=new Error(publicErrorMessage(error));
  err.definite=/^(?:22|23|40|42|P0001|PGRST)/.test(String(error?.code||''));
  return err;
}

function conflict() {
  const err=new Error('La agenda cambió en otro dispositivo. Revisa los datos actualizados antes de volver a guardar.');err.definite=true;return err;
}

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}

/** Copia independiente: las pantallas del dueño modifican state en el mismo objeto. */
export function saveSnapshot(state, rows) {
  return { state: copy(state), rows: copy(rows) };
}

function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  return ak.length === bk.length && ak.every((k) => Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k]));
}

function changes(before, after) {
  const patch = {};
  for (const key of Object.keys(after)) {
    if (!same(before[key], after[key])) patch[key] = after[key];
  }
  return patch;
}

function byId(items) {
  const map = new Map();
  for (const item of items) {
    if (!item || !item.id || map.has(item.id)) throw new Error('La agenda tiene registros inválidos. Vuelve a abrirla.');
    map.set(item.id, item);
  }
  return map;
}

/** Solo quitar el bloqueo identificado por el botón de quitar, nunca filas ausentes por otros motivos. */
function planRows(state, original, options) {
  const plans = {};
  for (const table of TABLES) {
    if (!Array.isArray(state[table]) || !Array.isArray(original[table])) {
      throw new Error('La agenda está incompleta. Vuelve a abrirla.');
    }
    const before = byId(original[table]);
    const after = byId(state[table]);
    const removed = [...before.keys()].filter((id) => !after.has(id));
    for (const id of after.keys()) {
      if (isUuid(id) && !before.has(id)) throw conflict();
    }
    if (removed.length && (table !== 'blocks' || removed.length !== 1 || removed[0] !== options.deleteBlockId)) {
      throw new Error('No se pueden borrar datos de la agenda al guardar. No se guardó este cambio.');
    }
    if (table === 'blocks' && options.deleteBlockId && (removed.length !== 1 || removed[0] !== options.deleteBlockId)) {
      throw conflict();
    }
    plans[table] = { before, after, removed };
  }
  return plans;
}

function expectFields(query, row, fields) {
  for (const key of new Set(fields)) {
    if (!Object.prototype.hasOwnProperty.call(row, key)) throw conflict();
    const value = row[key];
    if (value == null) query = query.is(key, null);
    else query = query.eq(key, typeof value === 'object' ? JSON.stringify(value) : value);
  }
  return query;
}

async function updateRow(client, table, businessId, id, raw, patch) {
  const keys = Object.keys(patch);
  if (!keys.length) return;
  let query = client.from(table).update(patch).eq('id', id);
  if (table !== 'businesses') query = query.eq('business_id', businessId);
  // No sobreescribir un cambio concurrente en la cita (ni devolverla a un horario anterior).
  const fields = keys.filter((key) => !PRIVATE_FIELDS.has(key));
  if (typeof raw.updated_at === 'string' && raw.updated_at) fields.push('updated_at');
  if (table === 'appointments') fields.push(...APPT_FIELDS);
  const { data, error } = await expectFields(query, raw, fields).select('id');
  if (error) throw fail(error);
  if (!data || data.length !== 1) throw conflict();
}

async function insertRow(client, table, row) {
  // El servidor asigna el id. Solo reintentar una cita NUEVA si se ocupó su código.
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await client.from(table).insert(row).select('id').single();
    if (!error && data && isUuid(data.id)) return data.id;
    const duplicateCode = error && /appointments_code_key|duplicate key/i.test(String(error.message || ''))
      && /code/i.test(String(error.message || ''));
    if (table !== 'appointments' || !duplicateCode || attempt === 4) throw fail(error);
    row.code = makeCode();
  }
  throw new Error('No se pudo guardar la cita.');
}

function rowFor(table, item, businessId, idMap) {
  if (table === 'staff') return staffToRow(item, businessId);
  if (table === 'services') return serviceToRow(item, businessId);
  if (table === 'clients') return clientToRow(item, businessId);
  if (table === 'appointments') return appointmentToRow(item, businessId, idMap);
  return blockToRow(item, businessId, idMap);
}

/** Guardado acotado: comparar con la apertura, escribir cambios y conservar lo demás. */
export async function saveExistingBusiness(client, state, snapshot, resolveLogo, options = {}) {
  const original = snapshot && snapshot.state;
  const businessId = state && state.business && state.business.id;
  if (!original || original.business.id !== businessId || !isUuid(businessId)) throw conflict();

  // Comprobar todas las bajas antes de escribir nada.
  const plans = planRows(state, original, options);
  const rawRows = {};
  for (const table of TABLES) rawRows[table] = byId(snapshot.rows[table]);
  const rawBusiness = snapshot.rows.businesses[0];
  if (!rawBusiness || rawBusiness.id !== businessId) throw conflict();

  const beforeLogo = original.business.logoPath || null;
  const logoChanged = !same(original.business.logoDataUrl, state.business.logoDataUrl);
  const logoPath = logoChanged ? await resolveLogo(client, state.business) : beforeLogo;
  const patch = changes(businessPatch(original, beforeLogo), businessPatch(state, logoPath));
  // Estos campos los cambia el instalador por su RPC, no el guardado de la agenda.
  delete patch.plan;
  delete patch.plan_status;
  delete patch.plan_expires_at;
  await updateRow(client, 'businesses', businessId, businessId, rawBusiness, patch);

  const idMap = new Map();
  for (const table of TABLES) {
    const { before, after } = plans[table];
    for (const [id, item] of after) {
      if (before.has(id)) {
        if (!same(before.get(id), item)) {
          const oldRow = rowFor(table, before.get(id), businessId, new Map());
          const newRow = rowFor(table, item, businessId, idMap);
          const rowPatch = changes(oldRow, newRow);
          const raw = rawRows[table].get(id);
          if (!raw) throw conflict();
          await updateRow(client, table, businessId, id, raw, rowPatch);
        }
        idMap.set(id, id);
      } else {
        const row = rowFor(table, item, businessId, idMap);
        idMap.set(id, await insertRow(client, table, row));
      }
    }
  }

  for (const id of plans.blocks.removed) {
    const raw = rawRows.blocks.get(id);
    if (!raw) throw conflict();
    const query = client.from('blocks').delete().eq('id', id).eq('business_id', businessId);
    const fields = Object.keys(blockToRow(plans.blocks.before.get(id), businessId, new Map()));
    const { data, error } = await expectFields(query, raw, fields).select('id');
    if (error) throw fail(error);
    if (!data || data.length !== 1) throw conflict();
  }
}

/** V2: todos los cambios de PostgreSQL se preparan antes de hacer una sola llamada RPC.
 * La fila original completa sirve de versión (incluye notas, emails y timestamps).
 * Se manda en el body, no en una URL. Los IDs nuevos se asignan en memoria para
 * permitir referencias a clientes/profesionales/servicios creados en el mismo guardado.
 */
export function buildAtomicOperations(state, snapshot, options = {}, logoPath = null) {
  const original = snapshot && snapshot.state;
  const businessId = state && state.business && state.business.id;
  if (!original || original.business.id !== businessId || !isUuid(businessId)) throw conflict();
  const plans = planRows(state, original, options);
  const rawBusiness = snapshot.rows.businesses[0];
  if (!rawBusiness || rawBusiness.id !== businessId) throw conflict();

  const operations = [];
  const businessChanges = changes(businessPatch(original, original.business.logoPath || null), businessPatch(state, logoPath));
  delete businessChanges.plan;
  delete businessChanges.plan_status;
  delete businessChanges.plan_expires_at;
  if (Object.keys(businessChanges).length) {
    operations.push({table:'businesses',action:'update',id:businessId,expected:rawBusiness,patch:businessChanges});
  }
  const idMap = new Map();
  for (const table of TABLES) {
    const {before, after} = plans[table];
    for (const id of after.keys()) {
      if (idMap.has(id)) throw new Error('La agenda tiene identificadores duplicados.');
      idMap.set(id,before.has(id) ? id : globalThis.crypto.randomUUID());
    }
  }
  for (const table of TABLES) {
    const {before, after} = plans[table];
    const rawRows = byId(snapshot.rows[table]);
    for (const [id,item] of after) {
      if (before.has(id)) {
        if (same(before.get(id),item)) continue;
        const raw = rawRows.get(id);
        if (!raw) throw conflict();
        const oldRow = rowFor(table,before.get(id),businessId,new Map());
        const newRow = rowFor(table,item,businessId,idMap);
        const patch = changes(oldRow,newRow);
        delete patch.business_id;
        if (Object.keys(patch).length) {
          operations.push({table,action:'update',id,expected:raw,patch});
        }
      } else {
        const patch = rowFor(table,item,businessId,idMap);
        delete patch.business_id;
        operations.push({table,action:'insert',id:idMap.get(id),patch});
      }
    }
  }
  for (const id of plans.blocks.removed) {
    const raw = byId(snapshot.rows.blocks).get(id);
    if (!raw) throw conflict();
    operations.push({table:'blocks',action:'delete',id,expected:raw});
  }
  return operations;
}

export async function saveExistingBusinessAtomic(client,state,snapshot,resolveLogo,options={}) {
  if (!snapshot || !snapshot.state || !state || !state.business || snapshot.state.business.id !== state.business.id) throw conflict();
  const original = snapshot.state;
  const beforeLogo = original.business.logoPath || null;
  // Validar incluso antes de tocar Storage. Storage es externo a PostgreSQL:
  // no prometer rollback de un objeto ya subido; se documenta como riesgo separado.
  let operations = buildAtomicOperations(state,snapshot,options,beforeLogo);
  if (!same(original.business.logoDataUrl,state.business.logoDataUrl)) {
    const logoPath = await resolveLogo(client,state.business);
    operations = buildAtomicOperations(state,snapshot,options,logoPath);
  }
  if (!operations.length) return;
  const {data,error} = await client.rpc('save_agenda_atomic',{p_business_id:state.business.id,p_operations:operations});
  if (error) throw fail(error);
  if (data !== operations.length) throw new Error('No se pudo verificar el guardado. Revisa la agenda antes de repetir.');
}
