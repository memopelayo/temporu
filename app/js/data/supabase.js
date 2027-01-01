/**
 * Adaptador de Supabase.
 * La llave es la anon (pública). La reserva del cliente entra por RPC.
 * El alta del cliente y el correo de resumen pasan por funciones: la llave
 * service_role no entra al navegador. La contraseña no se guarda aquí.
 */
import {
  authErrorMessage, classifyKey, createPayload, isUuid, logoUrl, publicErrorMessage, stateFromRows,
  supabaseUrlOk, withLogo,
} from './map.js?v=20261230f1';
import { saveExistingBusinessAtomic, saveSnapshot } from './sync.js?v=5b8a793a7a';
import { normalizeBookingOrigin } from '../booking-origin.js?v=beee3d9696';
import { createTeamAccess } from '../team/connection.js?v=20261230a3';
import {createMediaAccess,applyBusinessMedia} from '../team/business-media.js?v=20261229a1';

import {createAccountSecurity} from './account-security.js?v=20270101account';

const CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
const PASSKEY_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.105.0/+esm';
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
  const snapshots = new WeakMap();

  function ensure() {
    if (!clientPromise) {
      clientPromise = import(config.enablePasskeys ? PASSKEY_CDN : CDN).then(({ createClient }) => createClient(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          // Un enlace de confirmación no debe cambiar la sesión master.
          detectSessionInUrl: false,
          ...(config.enablePasskeys ? {experimental:{passkey:true}} : {}),
        },
      })).catch(() => {
        clientPromise = null;
        throw new Error('No se pudo cargar la conexión. Revisa la red.');
      });
    }
    return clientPromise;
  }

  const media=config?.businessMediaEnabled===true?createMediaAccess({base:url,anonKey,ensure}):null;

  function userOf(session) {
    const user = session && session.user;
    if (!user) return null;
    return { id: user.id, email: user.email || '', ...(config.enablePasskeys ? {name:String(user.user_metadata?.full_name || user.user_metadata?.name || '').slice(0,120)} : {}) };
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

  const passkeysAvailable = config.enablePasskeys === true && typeof window !== 'undefined' && window.isSecureContext && typeof window.PublicKeyCredential === 'function' && !!navigator.credentials;
  async function passkeyClient(authenticated = true) {
    if (!config.enablePasskeys) throw new Error('Las llaves de acceso no están habilitadas.');
    const client = await ensure();
    if (authenticated) {
      const result = await client.auth.getUser();
      if (result.error || !result.data?.user) throw new Error('Inicia sesión de nuevo.');
    }
    return client;
  }
  async function verifiedUser() {
    const client = await passkeyClient(false);
    const result = await client.auth.getUser();
    if (result.error || !result.data?.user) return null;
    return userOf({user:result.data.user});
  }
  async function signInPasskey() {
    if (!passkeysAvailable) throw new Error('Dispositivo no compatible.');
    const client = await passkeyClient(false);
    const {data,error} = await client.auth.signInWithPasskey();
    if (error) throw error;
    if (!data?.session || !data?.user) throw new Error('No se confirmó el acceso.');
    return {user:userOf(data.session)};
  }
  async function registerPasskey() {
    if (!passkeysAvailable) throw new Error('Dispositivo no compatible.');
    const client = await passkeyClient();
    const {data,error} = await client.auth.registerPasskey();
    if (error) throw error;
    if (!data) throw new Error('No se confirmó el registro.');
    return data;
  }
  async function listPasskeys() {
    const client = await passkeyClient();
    const {data,error} = await client.auth.passkey.list();
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('No se pudo consultar la lista.');
    return data;
  }
  async function deletePasskey(id) {
    const client = await passkeyClient();
    const {error} = await client.auth.passkey.delete({passkeyId:id});
    if (error) throw error;
  }
  async function renamePasskey(id, name) {
    const client = await passkeyClient();
    const {error} = await client.auth.passkey.update({passkeyId:id,friendlyName:name});
    if (error) throw error;
  }

  // Opaque, cosmetic-only device relay. No role or access decision is made here.
  async function masterAppearanceIssue(previous) {
    const client=await ensure();
    const {data,error}=await client.rpc('temporary_master_appearance_issue',{p_previous:previous||null});
    if(error||!(/^[0-9a-f]{64}$/.test(data))) throw new Error('No se pudo reconocer este navegador.');
    return data;
  }
  async function masterAppearanceCheck(token,email) {
    if(!/^[0-9a-f]{64}$/.test(token)||!email) return false;
    const client=await ensure();
    const {data,error}=await client.rpc('temporary_master_appearance_check',{p_token:token,p_email:email});
    return !error&&data===true;
  }
  async function masterAppearanceForget(token) {
    if(!/^[0-9a-f]{64}$/.test(token))return;
    const client=await ensure();
    const {error}=await client.rpc('temporary_master_appearance_forget',{p_token:token});
    if(error)throw new Error('No se pudo revocar el reconocimiento.');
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
    const state = stateFromRows(business, staff.data, services.data, clients.data, appointments.data, blocks.data, logo);
    await applyBusinessMedia(state,media);
    snapshots.set(state, saveSnapshot(state, {
      businesses: [business], staff: staff.data || [], services: services.data || [],
      clients: clients.data || [], appointments: appointments.data || [], blocks: blocks.data || [],
    }));
    return state;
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
    return applyBusinessMedia(withLogo(data, url),media);
  }

  async function findPublic(code) {
    const client = await ensure();
    const { data, error } = await client.rpc('public_appointment', {
      p_code: String(code || '').trim().toUpperCase(),
    });
    if (error) throw fail(error);
    if (!data || !data.state || !data.appt) return null;
    return { state: await applyBusinessMedia(withLogo(data.state, url),media), appt: data.appt };
  }

  async function bookPublic(input) {
    const client = await ensure();
    const email = cleanBookingEmail(input && input.email);
    if (!email || email.length>320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("El correo electrónico válido es obligatorio para reservar.");
    const args = {
      p_slug: input.slug,
      p_service_id: input.serviceId,
      p_staff_id: input.staffId || 'any',
      p_date: input.date,
      p_start: input.start,
      p_name: input.name,
      p_whatsapp: input.whatsapp,
    };
    // Attribution never blocks an older deployment: retry only when the new endpoint is absent.
    // A network or business error is NOT retried (the booking may already exist).
    const origin=normalizeBookingOrigin(input.bookingOrigin);
    if(origin!=='unknown'){
      const attributed=await client.rpc('public_book_attributed',{...args,p_email:email||null,p_origin:origin});
      if(!attributed.error){
        if(!attributed.data)throw new Error('No se pudo apartar ese horario.');
        return attributed.data;
      }
      if(attributed.error.code!=='PGRST202')throw fail(attributed.error);
    }
    const result = await client.rpc('public_book', {...args,p_email:email});
    if (result.error) throw fail(result.error);
    if (!result.data) throw new Error('No se pudo apartar ese horario.');
    return result.data;
  }

  async function sendCitaConfirmacion(code) {
    const client = await ensure();
    const { data, error } = await client.functions.invoke('cita-confirmacion', {
      body: typeof code==='object'&&code!==null?{business:code.business,appointment:code.appointment}:{ code: String(code || '').trim().toUpperCase() },
    });
    const parsed = await readFunction(data, error);
    if (error && functionMissing(error, parsed)) return { sent: false, reason: 'unavailable' };
    if (error || !parsed) return { sent: false, reason: 'error' };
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
    void sendAppointmentUpdate({code:input.code});
    return data;
  }

  async function cancelPublic(code) {
    const client = await ensure();
    const { data, error } = await client.rpc('public_cancel', { p_code: code });
    if (error) throw fail(error);
    if (!data) throw new Error('No se pudo cancelar la cita.');
    void sendAppointmentUpdate({code});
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
    // Versioned R2 media is managed only by its authorized gateway.
    // An unrelated settings save must preserve the legacy pointer.
    if (media) return business.logoPath || null;
    const current = business.logoDataUrl || '';
    if (current.startsWith('data:')) return uploadLogo(client, business.id, current);
    if (!current) return null;
    return business.logoPath || null;
  }

  async function save(state, options) {
    if (!state || !state.business) throw new Error('El negocio no tiene id');
    await requireUser();
    const client = await ensure();
    if (!isUuid(state.business.id)) {
      if (!isUuid(state.business.ownerId)) throw new Error('Falta la cuenta del cliente.');
      const { data: id, error } = await client.rpc(state.teamOnboarding ? 'team_create_business' : 'create_business', { p: createPayload(state) });
      if (error) throw fail(error);
      if (!isUuid(id)) throw new Error('No se pudo crear el negocio.');
      state.business.id = id;
      delete state.teamOnboarding;
      if (!media && state.business.logoDataUrl && String(state.business.logoDataUrl).startsWith('data:')) {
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
    const snapshot = snapshots.get(state);
    // Una copia ya usada no se reintenta a ciegas: la respuesta puede perderse después del commit.
    snapshots.delete(state);
    await saveExistingBusinessAtomic(client, state, snapshot, resolveLogo, options);
    await setActive(businessId);
    const fresh = await load(businessId);
    if (!fresh) throw new Error('No se pudo volver a abrir la agenda.');
    return fresh;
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
    if (payload && payload.token) body.token = String(payload.token).replace(/\D/g, '').slice(0, 6);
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
      passwordPending: !!parsed.passwordPending,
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

  async function resetMasterPruebas() {
    return { ok: false, message: 'El borrado masivo fue retirado. Usa la eliminación individual de negocios de prueba.' };
  }

  async function inviteAdminFromAlta(businessId) {
    const client = await ensure();
    const created = await client.rpc('team_master_invite_admin', { p_bid: businessId });
    if (created.error) throw fail(created.error);
    const invite = created.data || {};
    const { data, error } = await client.functions.invoke('admin-invite', {
      body: { businessId, inviteId: invite.id },
    });
    const parsed = await readFunction(data, error);
    const link = invite.id ? ('invite:' + invite.id) : '';
    if (error && functionMissing(error, parsed)) return { sent: false, reason: 'unavailable', invite, link };
    if (error || !parsed) return { sent: false, reason: 'error', invite, link };
    return { sent: !!parsed.sent, reason: parsed.reason || '', invite, link: parsed.link || link };
  }

  async function sendAdminInvite(businessId, inviteId) {
    const client = await ensure();
    const { data, error } = await client.functions.invoke('admin-invite', {
      body: { businessId, inviteId },
    });
    const parsed = await readFunction(data, error);
    if (error && functionMissing(error, parsed)) return { sent: false, reason: 'unavailable' };
    if (error || !parsed) return { sent: false, reason: 'error' };
    return { sent: !!parsed.sent, reason: parsed.reason || '', link: parsed.link || '' };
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

  async function proRpc(name, args = {}) {
    const client = await ensure();
    const { data, error } = await client.rpc(name, args);
    if (error) {
      if (name === 'pro_public_locations' && error.code === 'PGRST202') return [];
      throw fail(error);
    }
    return data;
  }

  async function sendAppointmentUpdate(input={}) {
    try {
      const client=await ensure();const r=await client.functions.invoke('appointment-updates',{body:input});
      const parsed=await readFunction(r.data,r.error);
      return parsed||{ok:false,reason:'pending'};
    } catch {return {ok:false,reason:'pending'};}
  }
  return {
    sendAppointmentUpdate,
    staffWeeklyHoursSave:({bid,id,expected,hours,confirm})=>proRpc('staff_weekly_hours_save',{p_bid:bid,p_staff:id,p_expected:expected,p_hours:hours,p_confirm:confirm}),
    absenceList:bid=>proRpc('absence_list',{p_bid:bid}),
    absenceStartRebooking:(bid,id)=>proRpc('absence_start_rebooking',{p_bid:bid,p_case:id}),
    absenceManualRebook:(bid,item,r,method)=>proRpc('absence_manual_rebook',{p_bid:bid,p_item:item,p_business:r.business_id,p_staff:r.staff_id,p_service:r.service_id,p_day:r.day,p_start:r.start_min,p_price:r.price,p_method:method}),
    absenceRegister:args=>proRpc('absence_register',args),
    absenceRelease:(bid,id)=>proRpc('absence_release',{p_bid:bid,p_case:id}),
    absenceCandidates:(bid,item,day)=>proRpc('absence_candidates',{p_bid:bid,p_item:item,p_day:day}),
    absenceOfferCreate:(bid,item,options,id)=>proRpc('absence_offer_create',{p_bid:bid,p_item:item,p_options:options,p_request:id}),
    absenceManual:args=>proRpc('absence_manual',args),
    absenceLatestToken:token=>proRpc('absence_latest_token',{p_token:token}),
    absencePublicOffer:token=>proRpc('absence_public_offer',{p_token:token}),
    absenceAccept:(token,id)=>proRpc('absence_accept',{p_token:token,p_option:id}),
    absenceOtherCandidates:(token,day)=>proRpc('absence_other_candidates',{p_token:token,p_day:day}),
    absenceAcceptOther:(token,r)=>proRpc('absence_accept_other',{p_token:token,p_business:r.business_id,p_staff:r.staff_id,p_service:r.service_id,p_day:r.day,p_start:r.start_min,p_price:r.price}),
    absenceRequestOther:token=>proRpc('absence_request_other',{p_token:token}),
    proCommercialPreview: brand => proRpc('pro_commercial_preview',{p_brand:brand}),
    proCommercialApprove: (brand,fingerprint,accept) => proRpc('pro_commercial_approve',{p_brand:brand,p_fingerprint:fingerprint,p_accept:accept}),
    proCommercialApply: args => proRpc('pro_commercial_apply',args),
    proScope: () => proRpc('pro_scope'),
    proMyLocations: () => proRpc('pro_my_locations'),
    proOperationPermissions: local => proRpc('pro_operation_permissions',{p_local:local}),
    proListAccess: brand => proRpc('pro_list_access',{p_brand:brand}),
    proListInvites: brand => proRpc('pro_list_invites',{p_brand:brand}),
    proCreateInvite: args => proRpc('pro_create_invite',args),
    proRevokeInvite: (brand,id) => proRpc('pro_revoke_invite',{p_brand:brand,p_id:id}),
    proMyInvites: () => proRpc('pro_my_invites'),
    proAcceptInvite: id => proRpc('pro_accept_invite',{p_id:id}),
    async proDeliverInvite(brandId,inviteId){
      const client=await ensure();const {data,error}=await client.functions.invoke('pro-invite-delivery',{body:{brandId,inviteId}});
      if(error||!data?.ok)throw Error('No se confirmó el envío. Revisa antes de reenviar.');
      return data;
    },
    async proVerifyInviteToken(hash){
      if(!/^[A-Za-z0-9_-]{30,256}$/.test(hash))throw Error('Enlace inválido.');
      const client=await ensure();
      const {data,error}=await client.auth.verifyOtp({token_hash:hash,type:'email'});
      if(error||!data?.user?.id)throw Error('El enlace venció o no es válido. Pide otro.');
      return {id:data.user.id,email:data.user.email||''};
    },
    async proSetInvitePassword(expected,password){
      const client=await ensure();
      const before=await client.auth.getUser();
      if(before.error||before.data.user?.id!==expected)throw Error('La sesión cambió.');
      const {data,error}=await client.auth.updateUser({password});
      if(error||data?.user?.id!==expected)throw Error('No se confirmó la contraseña. Revisa e intenta de nuevo.');
    },
    proGrantAccess: args => proRpc('pro_access_by_email',args),
    proRevokeAccess: (brand,user) => proRpc('pro_set_access',{p_brand:brand,p_user:user,p_local:null,p_seat:1,p_permissions:null}),
    proDashboard: args => proRpc('pro_dashboard', args),
    proAnalytics: ({p_export,...args}) => proRpc('pro_analytics', args),
    proAbsenceOverview: brand => proRpc('pro_absence_overview',{p_brand:brand}),
    proNotificationFeed: brand => proRpc('pro_notification_feed',{p_brand:brand}),
    proNotificationAck: (brand,ids) => proRpc('pro_notification_ack',{p_brand:brand,p_ids:ids}),
    proAlertList: brand => proRpc('pro_alert_list',{p_brand:brand}),
    proAlertCount: brand => proRpc('pro_alert_count',{p_brand:brand}),
    proAlertPreferences: (brand,local=null) => proRpc('pro_alert_preferences',{p_brand:brand,p_local:local}),
    proSaveAlertPreferences: args => proRpc('pro_save_alert_preferences',args),
    proAlertAction: args => proRpc('pro_alert_action',args),
    proLocations: brand => proRpc('pro_locations', { p_brand: brand }),
    proCreateLocation: args => proRpc('pro_create_location', args),
    proPublicLocations: slug => proRpc('pro_public_locations', { p_slug: slug }),
    kind: 'supabase',
    connected: true,
    team: createTeamAccess(ensure,url),
    media,
    session,
    ...createAccountSecurity(ensure),
    passkeysConfigured:config.passkeysConfigured === true,
    passkeysAvailable,
    masterAppearanceIssue, masterAppearanceCheck, masterAppearanceForget,
    verifiedUser, signInPasskey, registerPasskey, listPasskeys, deletePasskey, renamePasskey,
    signIn,
    signUp,
    signOut,
    isMaster,
    commercialLeadScopes:()=>proRpc('commercial_lead_scopes'),
    commercialLeadsList:(division,limit=100,offset=0)=>proRpc('commercial_leads_list',{p_division:division,p_limit:limit,p_offset:offset}),
    commercialLeadSave:(division,payload)=>proRpc('commercial_lead_save',{p_division:division,p_payload:payload}),
    commercialLeadNotes:(division,id)=>proRpc('commercial_lead_notes_list',{p_division:division,p_id:id}),
    commercialLeadDelete:(division,id)=>proRpc('commercial_lead_delete',{p_division:division,p_id:id}),
    masterPanelAction:(action,payload={})=>proRpc('master_panel_action',{p_action:action,p_payload:payload}),
    async masterMarketDensity(body){const client=await ensure();const result=await client.functions.invoke('commercial-market-density',{body});const parsed=await readFunction(result.data,result.error);if(result.error||!parsed?.ok)throw Error(parsed?.message||'Análisis de mercado no disponible.');return parsed;},
    masterCommercialMap:()=>proRpc('master_commercial_map'),
    masterCommercialProspect:(id,stage,note)=>proRpc('master_commercial_prospect',{p_place_id:id,p_stage:stage,p_note:note}),
    masterWorkQueue:()=>proRpc('installer_work_queue'),
    masterOperatorOverview:()=>proRpc('installer_operator_overview'),
    async masterProviderStatus(){
      const client=await ensure();const r=await client.functions.invoke('operator-system',{body:{}});
      const parsed=await readFunction(r.data,r.error);
      if(r.error||!parsed?.ok)throw Error('No se pudieron consultar proveedores.');
      return parsed;
    },
    masterHistory:(before=null)=>proRpc('installer_operator_history',{p_before:before}),
    masterTestAction:(id,action,confirm)=>proRpc('installer_test_action',{p_bid:id,p_action:action,p_confirm:confirm}),
    provisionClient,
    sendResumen,
    resetMasterPruebas,
    inviteAdminFromAlta,
    sendAdminInvite,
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




