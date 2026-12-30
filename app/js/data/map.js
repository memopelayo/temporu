/** Traducción entre la agenda y las filas de Supabase. Sin red. */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SOURCES = ['local', 'linea', 'sincita'];

export function isUuid(value) {
  return UUID_RE.test(String(value || ''));
}

export function jwtPayload(key) {
  const parts = String(key || '').split('.');
  if (parts.length < 2 || !parts[1]) return null;
  try {
    const pad = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(pad + '='.repeat((4 - (pad.length % 4)) % 4));
    return JSON.parse(json);
  } catch (e) {
    return null;
  }
}

/** empty | anon | secret | unknown. La app solo acepta anon. */
export function classifyKey(key) {
  const value = String(key || '').trim();
  if (!value) return 'empty';
  if (/\s/.test(value)) return 'unknown';
  if (value.startsWith('sb_secret_')) return 'secret';
  if (value.startsWith('sb_publishable_')) return 'anon';
  const payload = jwtPayload(value);
  if (payload && payload.role === 'service_role') return 'secret';
  if (payload && payload.role === 'anon') return 'anon';
  if (value.includes('service_role')) return 'secret';
  return 'unknown';
}

/** Liga de regreso al confirmar el correo, según la página donde se creó la cuenta.
 *  /alta/ vuelve a /alta/, para seguir creando el negocio con la misma cuenta.
 *  /app/ vuelve a /app/index.html. Una carpeta /admin/ vuelve al index de su padre. */
export function ownerIndexPath(pathname) {
  let path = String(pathname || '/');
  const alta = path.match(/^(.*)\/alta(?:\/(?:index\.html)?)?$/);
  if (alta) return (alta[1] || '') + '/alta/';
  path = path.replace(/\/admin\/(?:index\.html)?$/, '/');
  if (!path.endsWith('/')) path = path.replace(/[^/]*$/, '');
  if (!path.endsWith('/')) path += '/';
  return path + 'index.html';
}

export function supabaseUrlOk(url) {
  try {
    const parsed = new URL(String(url || '').trim());
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return false;
    if (parsed.protocol === 'https:') return true;
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    return parsed.protocol === 'http:' && local;
  } catch (e) {
    return false;
  }
}

export function hhmmToMin(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 24 || m > 59) return null;
  const total = h * 60 + m;
  if (total < 0 || total > 1440) return null;
  return total;
}

export function minToHhmm(total) {
  const n = Number(total);
  if (!Number.isFinite(n)) return '';
  const h = Math.floor(n / 60);
  const m = n % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

function digits(value) {
  return String(value || '').replace(/\D/g, '');
}

function num(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function logoUrl(base, path) {
  if (!path) return null;
  const root = String(base || '').replace(/\/$/, '');
  const encoded = String(path).split('/').map((part) => encodeURIComponent(part)).join('/');
  return root + '/storage/v1/object/public/logos/' + encoded;
}

export function withLogo(state, base) {
  if (!state || !state.business) return state;
  const path = state.business.logoPath || null;
  state.business.logoDataUrl = logoUrl(base, path);
  return state;
}

export function businessFromRow(row, logo) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    giroId: row.giro_id,
    address: row.address || '',
    lat: row.lat,
    lng: row.lng,
    whatsapp: row.whatsapp || '',
    hours: row.hours || [],
    cancelHours: row.cancel_hours,
    plan: row.plan,
    planStatus: row.plan_status || 'activo',
    planExpiresAt: row.plan_expires_at || null,
    brandColor: row.brand_color,
    logoPath: row.logo_path || null,
    logoDataUrl: logo || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function staffFromRow(row) {
  return {
    id: row.id,
    name: row.name,
    role: row.role || '',
    weeklyHours: row.weekly_hours ?? null,
    teamVersion: row.team_version,
    color: row.color,
    active: row.active !== false,
  };
}

export function serviceFromRow(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category || '',
    durationMin: row.duration_min,
    price: row.price_mxn,
    icon: row.icon || 'sparkle',
    note: row.note || '',
    active: row.active !== false,
  };
}

export function clientFromRow(row) {
  return {
    id: row.id,
    name: row.name,
    whatsapp: row.whatsapp || '',
    notes: row.notes || '',
    freqWeeks: row.freq_weeks,
    example: !!row.example,
    createdAt: row.created_at,
  };
}

export function appointmentFromRow(row) {
  return {
    id: row.id,
    code: row.code,
    referenceCode: row.reference_code || '',
    clientId: row.client_id,
    clientName: row.client_name,
    clientEmail: row.client_email || '',
    whatsapp: row.whatsapp || '',
    staffId: row.staff_id,
    staffName: row.staff_name || '',
    serviceId: row.service_id,
    serviceName: row.service_name,
    date: row.date,
    start: minToHhmm(row.start_min),
    end: minToHhmm(row.end_min),
    durationMin: row.duration_min,
    price: row.price_mxn,
    status: row.status,
    source: row.source,
    bookingOrigin: row.booking_origin || 'unknown',
    notes: row.notes || '',
    reminderSentAt: row.reminder_sent_at || null,
    example: !!row.example,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function blockFromRow(row) {
  return {
    id: row.id,
    staffId: row.staff_id || 'all',
    kind: row.kind,
    date: row.block_date || undefined,
    from: row.start_min == null ? undefined : minToHhmm(row.start_min),
    to: row.end_min == null ? undefined : minToHhmm(row.end_min),
    example: !!row.example,
  };
}

export function stateFromRows(business, staff, services, clients, appointments, blocks, logo) {
  return {
    v: 1,
    business: businessFromRow(business, logo),
    staff: (staff || []).map(staffFromRow),
    services: (services || []).map(serviceFromRow),
    clients: (clients || []).map(clientFromRow),
    appointments: (appointments || []).map(appointmentFromRow),
    blocks: (blocks || []).map(blockFromRow),
    exampleLoaded: !!business.example_loaded,
  };
}

export function createPayload(state) {
  const b = state.business;
  return {
    name: b.name,
    slug: b.slug,
    giroId: b.giroId,
    address: b.address || '',
    lat: b.lat == null || b.lat === '' ? null : Number(b.lat),
    lng: b.lng == null || b.lng === '' ? null : Number(b.lng),
    whatsapp: digits(b.whatsapp),
    hours: b.hours,
    cancelHours: Number(b.cancelHours) || 2,
    plan: b.plan,
    brandColor: b.brandColor || null,
    exampleLoaded: !!state.exampleLoaded,
    ownerId: isUuid(b.ownerId) ? b.ownerId : undefined,
    ...(state.teamOnboarding ? { adminDraft: state.teamOnboarding.adminDraft || null } : {}),
    staff: (state.staff || []).map((s) => ({
      ...(state.teamOnboarding && s.ownerProfile === true ? { ownerProfile: true } : {}),
      name: s.name,
      role: s.role || '',
      color: s.color || null,
      active: s.active !== false,
    })),
    services: (state.services || []).map((s) => ({
      name: s.name,
      category: s.category || '',
      durationMin: Number(s.durationMin) || 45,
      price: Math.round(Number(s.price) || 0),
      icon: s.icon || 'sparkle',
      note: s.note || '',
      active: s.active !== false,
    })),
  };
}

export function businessPatch(state, logoPath) {
  const b = state.business;
  const cancel = Number(b.cancelHours);
  return {
    name: String(b.name || '').trim().slice(0, 80),
    slug: String(b.slug || '').trim().toLowerCase(),
    giro_id: b.giroId,
    address: String(b.address || '').slice(0, 200),
    lat: num(b.lat),
    lng: num(b.lng),
    whatsapp: digits(b.whatsapp).slice(0, 15),
    hours: b.hours,
    cancel_hours: cancel >= 0 && cancel <= 72 ? cancel : 2,
    plan: b.plan,
    plan_status: b.planStatus === 'consulta' ? 'consulta' : 'activo',
    plan_expires_at: b.planExpiresAt || null,
    brand_color: b.brandColor || null,
    logo_path: logoPath,
    example_loaded: !!state.exampleLoaded,
  };
}

function mapId(id, idMap) {
  if (!id) return null;
  if (idMap && idMap.has(id)) return idMap.get(id);
  if (isUuid(id)) return id;
  return null;
}

export function staffToRow(person, businessId) {
  return {
    business_id: businessId,
    name: String(person.name || '').trim().slice(0, 80),
    role: String(person.role || '').slice(0, 40),
    color: person.color || null,
    active: person.active !== false,
  };
}

export function serviceToRow(service, businessId) {
  return {
    business_id: businessId,
    name: String(service.name || '').trim().slice(0, 80),
    category: String(service.category || '').slice(0, 40),
    duration_min: Number(service.durationMin) || 45,
    price_mxn: Math.max(0, Math.round(Number(service.price) || 0)),
    icon: service.icon || null,
    note: String(service.note || '').slice(0, 400),
    active: service.active !== false,
  };
}

export function clientToRow(client, businessId) {
  const weeks = Number(client.freqWeeks);
  return {
    business_id: businessId,
    name: String(client.name || '').trim().slice(0, 80),
    whatsapp: digits(client.whatsapp).slice(0, 15),
    notes: String(client.notes || '').slice(0, 500),
    freq_weeks: Number.isFinite(weeks) && weeks > 0 ? weeks : null,
    example: !!client.example,
  };
}

export function appointmentToRow(appt, businessId, idMap) {
  const start = hhmmToMin(appt.start);
  const dur = Number(appt.durationMin);
  if (start == null || !(dur > 0) || !DATE_RE.test(appt.date || '')) {
    throw new Error('La cita no tiene un horario válido.');
  }
  if (start + dur > 1440) throw new Error('La cita no tiene un horario válido.');
  const row = {
    business_id: businessId,
    code: String(appt.code || '').trim().toUpperCase(),
    client_id: mapId(appt.clientId, idMap),
    client_name: String(appt.clientName || '').trim().slice(0, 80),
    client_email: String(appt.clientEmail || '').trim().toLowerCase() || null,
    whatsapp: digits(appt.whatsapp).slice(0, 15),
    staff_id: mapId(appt.staffId, idMap),
    staff_name: String(appt.staffName || '').slice(0, 80),
    service_id: mapId(appt.serviceId, idMap),
    service_name: String(appt.serviceName || '').slice(0, 80),
    date: appt.date,
    start_min: start,
    end_min: start + dur,
    duration_min: dur,
    price_mxn: Math.max(0, Math.round(Number(appt.price) || 0)),
    status: appt.status === 'cancelada' ? 'cancelada' : 'confirmada',
    source: SOURCES.includes(appt.source) ? appt.source : 'local',
    notes: String(appt.notes || '').slice(0, 500),
    reminder_sent_at: appt.reminderSentAt || null,
    example: !!appt.example,
  };
  if (!/^(?:[A-Z0-9]{12}|[0-9A-F]{32})$/.test(row.code)) throw new Error('La cita no tiene un código válido.');
  if (appt.staffId && appt.staffId !== 'any' && !row.staff_id) throw new Error('Falta la persona de la cita.');
  return row;
}

export function blockToRow(block, businessId, idMap) {
  const staffId = !block.staffId || block.staffId === 'all' ? null : mapId(block.staffId, idMap);
  const row = {
    business_id: businessId,
    staff_id: staffId,
    kind: block.kind,
    block_date: null,
    start_min: null,
    end_min: null,
    example: !!block.example,
  };
  if (block.kind !== 'comida') row.block_date = block.date || null;
  if (block.kind !== 'dia') {
    row.start_min = hhmmToMin(block.from);
    row.end_min = hhmmToMin(block.to);
  }
  return row;
}

export function publicErrorMessage(error) {
  const raw = String((error && (error.message || error.details)) || '');
  if (/could not find the function|schema cache|PGRST202/i.test(raw)) {
    return 'Falta correr el esquema en Supabase. No se guardó nada.';
  }
  if (/appointments_no_overlap|exclusion constraint/i.test(raw)) {
    return 'Ese horario acaba de ocuparse. Elige otro.';
  }
  if (/duplicate key value/i.test(raw) && /slug/i.test(raw)) return 'Esa liga ya la usa otro negocio.';
  if (/duplicate key value/i.test(raw) && /code/i.test(raw)) return 'No se pudo guardar la cita. Intenta de nuevo.';
  if (/Ese plan no alcanza/.test(raw)) return 'Ese plan no alcanza para todas las personas activas.';
  const line = raw.split('\n')[0].replace(/^Error:\s*/i, '').trim();
  if (!line || /service_role|sb_secret|eyJ|password|jwt/i.test(line)) return 'No se pudo completar.';
  if (/^(Ese |Esta |La |El |Revisa |Escribe |Entra |Hay |No |Falta |Deja |Este |Solo |Confirma |Se )/.test(line)) {
    return line.slice(0, 240);
  }
  return 'No se pudo completar.';
}

export function authErrorMessage(error) {
  const raw = String((error && error.message) || '');
  if (/invalid login credentials/i.test(raw)) return 'Correo o contraseña incorrectos.';
  if (/email not confirmed/i.test(raw)) return 'Falta confirmar el correo. Revisa tu bandeja.';
  if (/already registered|already been registered/i.test(raw)) return 'Ese correo ya tiene cuenta. Entra con tu contraseña.';
  if (/email rate limit/i.test(raw)) return 'Se enviaron demasiados correos. Espera un momento e intenta de nuevo.';
  if (/password/i.test(raw)) return 'La contraseña no cumple lo que pide el proyecto.';
  return 'No se pudo entrar. Revisa el correo y la contraseña.';
}

