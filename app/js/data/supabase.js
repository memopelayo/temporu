/**
 * Adaptador de Supabase.
 * La llave es la anon (pública). La reserva del cliente entra por RPC.
 * El alta del cliente y el correo de resumen pasan por funciones: la llave
 * service_role no entra al navegador. La contraseña no se guarda aquí.
 */
import { makeCode } from '../util.js';
import {
  appointmentToRow, authErrorMessage, blockToRow, businessPatch, classifyKey, clientToRow,
  createPayload, isUuid, logoUrl, publicErrorMessage, serviceToRow, staffToRow, stateFromRows,
  supabaseUrlOk, withLogo,
} from './map.js';

const CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
const ACTIVE_KEY = 'agenda-citas-v1:supabase-active';

function fail(error) {
  return new Error(publicErrorMessage(error));
}

export function createSupabaseAdapter(config) {
  const url = String((config && config.url) || '').trim();
  const anonKey = String((config && config.anonKey) || '').trim();
  if (classifyKey(anonKey) !== 'anon') {
    throw new Error('La app solo acepta la llave anon.');
  }
  if (!supabaseUrlOk(url)) {
    throw new Error('La URL de Supabase no es válida.');
  }

  let clientPromise = null;

  function ensure() {
    if (!clientPromise) {
      clientPromise = import(CDN).then(({ createClient }) => createClient(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          // Un enlace de confirmación no debe cambiar la sesión master.
          detectSessionInUrl: false,
        },
      })).catch(() => {
        clientPromise = null;
        throw new Error('No se pudo cargar la conexión. Revisa la red.');
      });
    }
    return clientPromise;
  }

  function userOf(session) {
    const user = session && session.user;
    if (!user) return null;
    return { id: user.id, email: user.email || '' };
  }

  async function session() {
    const client = await ensure();
    const { data, error } = await client.auth.getSession();
    if (error) throw fail(error);
    return { required: true, user: userOf(data.session) };
  }

  async function signIn(email, password) {
    const client = await ensure();
    const { data, error } = await client.auth.signInWithPassword({
      email: String(email || '').trim(),
      password: String(password || ''),
    });
    if (error) return { user: null, message: authErrorMessage(error) };
    return { user: userOf(data.session), message: '' };
  }

  async function signUp() {
    return {
      user: null,
      message: 'La cuenta se crea en el alta, con la cuenta master. Aquí solo se entra.',
    };
  }

  async function signOut() {
    const client = await ensure();
    const { error } = await client.auth.signOut();
    if (error) throw fail(error);
  }

  async function requireUser() {
    const current = await session();
    if (!current.user) throw new Error('Entra con tu cuenta para guardar.');
    return current.user;
  }

  async function list() {
    const client = await ensure();
    const { data, error } = await client.rpc('installer_businesses');
    if (error) throw fail(error);
    return (data || []).map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      giroId: row.giro_id,
      plan: row.plan,
      planStatus: row.plan_status || 'activo',
      updatedAt: row.updated_at,
    }));
  }

  async function load(idOrSlug) {
    if (!idOrSlug) return null;
    const client = await ensure();
    let query = client.from('businesses').select('*');
    query = isUuid(idOrSlug) ? query.eq('id', idOrSlug) : query.eq('slug', idOrSlug);
    const { data: business, error } = await query.maybeSingle();
    if (error) throw fail(error);
    if (!business) return null;
    const [staff, services, clients, appointments, blocks] = await Promise.all([
      client.from('staff').select('*').eq('business_id', business.id).order('created_at'),
      client.from('services').select('*').eq('business_id', business.id).order('name'),
      client.from('clients').select('*').eq('business_id', business.id).order('created_at'),
      client.from('appointments').select('*').eq('business_id', business.id).order('date'),
      client.from('blocks').select('*').eq('business_id', business.id),
    ]);
    for (const part of [staff, services, clients, appointments, blocks]) {
      if (part.error) throw fail(part.error);
    }
    const logo = logoUrl(url, business.logo_path);
    return stateFromRows(business, staff.data, services.data, clients.data, appointments.data, blocks.data, logo);
  }

  async function loadActive() {
    let id = '';
    try { id = localStorage.getItem(ACTIVE_KEY) || ''; } catch (e) { id = ''; }
    if (!id) return null;
    return load(id);
  }

  async function setActive(id) {
    try { localStorage.setItem(ACTIVE_KEY, id || ''); } catch (e) { /* el aparato puede bloquear el almacén */ }
  }

  async function loadPublic(slug) {
    const client = await ensure();
    const { data, error } = await client.rpc('public_business', { p_slug: slug });
    if (error) throw fail(error);
    if (!data) return null;
    return withLogo(data, url);
  }

  async function findPublic(code) {
    const client = await ensure();
    const { data, error } = await client.rpc('public_appointment', {
      p_code: String(code || '').trim().toUpperCase(),
    });
    if (error) throw fail(error);
    if (!data || !data.state || !data.appt) return null;
    return { state: withLogo(data.state, url), appt: data.appt };
  }

  async function bookPublic(input) {
    const client = await ensure();
    const email = cleanBookingEmail(input && input.email);
    const args = {
      p_slug: input.slug,
      p_service_id: input.serviceId,
      p_staff_id: input.staffId || 'any',
      p_date: input.date,
      p_start: input.start,
      p_name: input.name,
      p_whatsapp: input.whatsapp,
    };
    // Sin correo no se manda p_email: la función que ya está en línea no lo conoce.
    if (!email) {
      const { data, error } = await client.rpc('public_book', args);
      if (error) throw fail(error);
      if (!data) throw new Error('No se pudo apartar ese horario.');
      return data;
    }
    const first = await client.rpc('public_book', Object.assign({ p_email: email }, args));
    if (!first.error) {
      if (!first.data) throw new Error('No se pudo apartar ese horario.');
      return first.data;
    }
    // La migración del correo todavía no está en la base. La cita se aparta igual.
    const raw = [first.error.message, first.error.details, first.error.hint, first.error.code].join(' ');
    if (!/could not find the function|schema cache|PGRST202/i.test(raw)) throw fail(first.error);
    const again = await client.rpc('public_book', args);
    if (again.error) throw fail(again.error);
    if (!again.data) throw new Error('No se pudo apartar ese horario.');
    again.data.emailDropped = true;
    return again.data;
  }

  async function sendCitaConfirmacion(code) {
    const client = await ensure();
    const { data, error } = await client.functions.invoke('cita-confirmacion', {
      body: { code: String(code || '').trim().toUpperCase() },
    });
    const parsed = await readFunction(data, error);
    if (error && functionMissing(error, parsed)) return { sent: false, reason: 'not_configured' };
    if (error || !parsed) return { sent: false, reason: 'not_configured' };
    return { sent: !!parsed.sent, reason: parsed.reason || '' };
  }

  async function reschedulePublic(input) {
    const client = await ensure();
    const { data, error } = await client.rpc('public_reschedule', {
      p_code: input.code,
      p_date: input.date,
      p_start: input.start,
    });
    if (error) throw fail(error);
    if (!data) throw new Error('No se pudo cambiar el horario.');
    return data;
  }

  async function cancelPublic(code) {
    const client = await ensure();
    const { data, error } = await client.rpc('public_cancel', { p_code: code });
    if (error) throw fail(error);
    if (!data) throw new Error('No se pudo cancelar la cita.');
    return data;
  }

  async function slugTaken(slug, exceptId) {
    const client = await ensure();
    const { data, error } = await client.rpc('slug_taken', {
      p_slug: slug,
      p_except: isUuid(exceptId) ? exceptId : null,
    });
    if (error) throw fail(error);
    return !!data;
  }

  async function uploadLogo(client, businessId, dataUrl) {
    const parsed = parseLogo(dataUrl);
    const path = businessId + '/logo.' + parsed.ext;
    const { error } = await client.storage.from('logos').upload(path, parsed.bytes, {
      upsert: true,
      contentType: parsed.type,
    });
    if (error) throw fail(error);
    return path;
  }

  async function resolveLogo(client, business) {
    const current = business.logoDataUrl || '';
    if (current.startsWith('data:')) return uploadLogo(client, business.id, current);
    if (!current) return null;
    return business.logoPath || null;
  }

  async function save(state) {
    if (!state || !state.business) throw new Error('El negocio no tiene id');
    await requireUser();
    const client = await ensure();
    if (!isUuid(state.business.id)) {
      if (!isUuid(state.business.ownerId)) throw new Error('Falta la cuenta del cliente.');
      const { data: id, error } = await client.rpc('create_business', { p: createPayload(state) });
      if (error) throw fail(error);
      if (!isUuid(id)) throw new Error('No se pudo crear el negocio.');
      state.business.id = id;
      if (state.business.logoDataUrl && String(state.business.logoDataUrl).startsWith('data:')) {
        try {
          const path = await uploadLogo(client, id, state.business.logoDataUrl);
          const { error: logoError } = await client.rpc('set_business_logo', { p_id: id, p_path: path });
          if (logoError) throw logoError;
        } catch (err) {
          state.logoWarning = (err && err.message) || 'El logo no se guardó.';
        }
      }
      state.business.logoDataUrl = null;
      await setActive(id);
      return state;
    }

    const businessId = state.business.id;
    const logoPath = await resolveLogo(client, state.business);
    const { data: updated, error: updateError } = await client.from('businesses')
      .update(businessPatch(state, logoPath))
      .eq('id', businessId)
      .select('id');
    if (updateError) throw fail(updateError);
    if (!updated || !updated.length) throw new Error('No se pudo guardar este negocio.');

    const idMap = new Map();
    const staffIds = await syncRows(client, 'staff', businessId, state.staff || [], (row) => staffToRow(row, businessId), idMap);
    const serviceIds = await syncRows(client, 'services', businessId, state.services || [], (row) => serviceToRow(row, businessId), idMap);
    const clientIds = await syncRows(client, 'clients', businessId, state.clients || [], (row) => clientToRow(row, businessId), idMap);
    const apptIds = await syncAppointments(client, businessId, state.appointments || [], idMap);
    const blockIds = await syncRows(client, 'blocks', businessId, state.blocks || [], (row) => blockToRow(row, businessId, idMap), idMap);
    await removeMissing(client, 'appointments', businessId, apptIds);
    await removeMissing(client, 'blocks', businessId, blockIds);
    await removeMissing(client, 'clients', businessId, clientIds);
    await removeMissing(client, 'staff', businessId, staffIds);
    await removeMissing(client, 'services', businessId, serviceIds);
    await setActive(businessId);
    return load(businessId);
  }

  async function remove(id) {
    await requireUser();
    const client = await ensure();
    const { error } = await client.rpc('installer_remove_business', { p_id: id });
    if (error) throw fail(error);
    if (isUuid(id)) {
      await client.storage.from('logos').remove([id + '/logo.jpg', id + '/logo.png', id + '/logo.webp']);
    }
    try {
      if (localStorage.getItem(ACTIVE_KEY) === id) localStorage.removeItem(ACTIVE_KEY);
    } catch (e) { /* sigue */ }
  }

  async function isMaster() {
    const client = await ensure();
    const { data, error } = await client.rpc('is_platform_master');
    if (error) {
      if (/could not find the function|schema cache|PGRST202/i.test(error.message || '')) {
        return { ok: false, pending: true };
      }
      throw fail(error);
    }
    return { ok: !!data, pending: false };
  }

  async function provisionClient(action, payload) {
    const client = await ensure();
    const body = { action: action };
    if (payload && payload.email) body.email = String(payload.email).trim().toLowerCase();
    if (action === 'start' && payload && typeof payload.password === 'string') body.password = payload.password;
    const { data, error } = await client.functions.invoke('alta-cliente', { body });
    const parsed = await readFunction(data, error);
    if (error && functionMissing(error, parsed)) {
      return {
        ok: false,
        unavailable: true,
        message: action === 'status'
          ? 'La revisión todavía no está activada en el servidor.'
          : 'El alta del cliente todavía no está activada en el servidor. No se creó la cuenta y no se mandó correo.',
      };
    }
    if (error || !parsed || parsed.ok === false) {
      return { ok: false, message: publicErrorMessage({ message: parsed && parsed.message }) };
    }
    return {
      ok: true,
      userId: parsed.userId || '',
      email: parsed.email || body.email || '',
      pending: !!parsed.pending,
      confirmed: !!parsed.confirmed,
      passwordChanged: parsed.passwordChanged,
    };
  }

  async function sendResumen(businessId) {
    const client = await ensure();
    const { data, error } = await client.functions.invoke('alta-resumen', { body: { businessId } });
    const parsed = await readFunction(data, error);
    if (error && functionMissing(error, parsed)) return { sent: false, reason: 'unavailable' };
    if (error || !parsed) return { sent: false, reason: 'error' };
    if (parsed.sent) return { sent: true };
    return { sent: false, reason: parsed.reason || 'not_configured' };
  }

  async function setBusinessPlan(id, plan, status) {
    await requireUser();
    const client = await ensure();
    const { error } = await client.rpc('installer_set_plan', {
      p_id: id,
      p_plan: plan,
      p_status: status === 'consulta' ? 'consulta' : 'activo',
    });
    if (error) throw fail(error);
  }

  return {
    kind: 'supabase',
    connected: true,
    session,
    signIn,
    signUp,
    signOut,
    isMaster,
    provisionClient,
    sendResumen,
    setBusinessPlan,
    list,
    load,
    loadActive,
    loadPublic,
    save,
    setActive,
    remove,
    findByCode: findPublic,
    findPublic,
    bookPublic,
    sendCitaConfirmacion,
    reschedulePublic,
    cancelPublic,
    slugTaken,
  };
}

function cleanBookingEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function functionMissing(error, parsed) {
  if (parsed && (parsed.message || parsed.ok === false || parsed.reason)) return false;
  const raw = String((error && error.message) || '');
  const status = error && error.context && error.context.status;
  return status === 404 || /Failed to send a request to the Edge Function|FunctionsFetchError|FunctionsRelayError/i.test(raw);
}

async function readFunction(data, error) {
  if (data && typeof data === 'object') return data;
  const context = error && error.context;
  if (context && typeof context.json === 'function') {
    try { return await context.json(); } catch (e) { return null; }
  }
  return null;
}

function parseLogo(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=\s]+)$/i.exec(String(dataUrl || ''));
  if (!match) throw new Error('El logo tiene que ser una imagen.');
  if (dataUrl.length > 400000) throw new Error('El logo es demasiado grande.');
  const bin = atob(match[2].replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const type = match[1].toLowerCase();
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  return { bytes, type, ext };
}

async function syncRows(client, table, businessId, items, toRow, idMap) {
  const kept = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const row = toRow(item);
    const id = await writeRow(client, table, item.id, row, businessId);
    if (item.id) idMap.set(item.id, id);
    kept.push(id);
  }
  return kept;
}

async function syncAppointments(client, businessId, items, idMap) {
  const kept = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const row = appointmentToRow(item, businessId, idMap);
    let id = null;
    let error = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const written = await writeRow(client, 'appointments', attempt === 0 ? item.id : null, row, businessId, true);
      id = written.id;
      error = written.error;
      if (!error) break;
      if (attempt === 0 && isUuid(item.id)) break;
      if (!/appointments_code_key|duplicate key/i.test(String(error.message || '')) || !/code/i.test(String(error.message || ''))) break;
      row.code = makeCode();
    }
    if (error) throw fail(error);
    if (item.id) idMap.set(item.id, id);
    kept.push(id);
  }
  return kept;
}

async function writeRow(client, table, itemId, row, businessId, soft) {
  if (isUuid(itemId)) {
    const { error } = await client.from(table).update(row).eq('id', itemId).eq('business_id', businessId);
    if (soft) return { id: itemId, error };
    if (error) throw fail(error);
    return itemId;
  }
  const { data, error } = await client.from(table).insert(row).select('id').single();
  if (soft) return { id: data ? data.id : null, error };
  if (error) throw fail(error);
  return data.id;
}

async function removeMissing(client, table, businessId, kept) {
  const { data, error } = await client.from(table).select('id').eq('business_id', businessId);
  if (error) throw fail(error);
  const drop = (data || []).map((row) => row.id).filter((id) => kept.indexOf(id) < 0);
  if (!drop.length) return;
  const { error: delError } = await client.from(table).delete().in('id', drop).eq('business_id', businessId);
  if (delError) throw fail(delError);
}
