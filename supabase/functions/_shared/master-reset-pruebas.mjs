/**
 * Borra negocios y cuentas de prueba. Temporal: se quita antes del lanzamiento.
 * platform_masters guarda correos, no user_id: se cruzan con auth.users.
 * Nunca borra una cuenta master ni la sesión que pidió el reinicio.
 */

export const RESET_CONFIRM = 'BORRAR';

export const RESET_TABLES = [
  { table: 'appointments', column: 'id' },
  { table: 'blocks', column: 'id' },
  { table: 'clients', column: 'id' },
  { table: 'services', column: 'id' },
  { table: 'staff', column: 'id' },
  { table: 'business_members', column: 'business_id' },
  { table: 'alta_clientes', column: 'user_id' },
  { table: 'admin_invitations', column: 'id', optional: true },
  { table: 'businesses', column: 'id' },
];

export function confirmExact(body) {
  return !!(body && body.confirm === RESET_CONFIRM);
}

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function missingRelation(error) {
  const raw = String((error && (error.message || error.code || error.details)) || '');
  return /does not exist|Could not find the table|PGRST205|42P01|schema cache|Invalid schema/i.test(raw);
}

export function protectedIdsFromMasters({ masterUserId, masterEmails, users }) {
  const emails = new Set((masterEmails || []).map(normalizeEmail).filter(Boolean));
  const ids = new Set();
  if (masterUserId) ids.add(String(masterUserId));
  for (const user of users || []) {
    if (!user || !user.id) continue;
    if (emails.has(normalizeEmail(user.email))) ids.add(String(user.id));
  }
  return ids;
}

export function isProtectedUser(user, protectedIds, masterEmails) {
  if (!user || !user.id) return true;
  if (protectedIds && protectedIds.has(String(user.id))) return true;
  const emails = masterEmails instanceof Set
    ? masterEmails
    : new Set((masterEmails || []).map(normalizeEmail).filter(Boolean));
  return emails.has(normalizeEmail(user.email));
}

export async function listAllAuthUsers(admin) {
  const users = [];
  const perPage = 1000;
  for (let page = 1; page <= 1000; page += 1) {
    const res = await admin.auth.admin.listUsers({ page, perPage });
    if (res.error) throw new Error('No se pudieron leer las cuentas.');
    const batch = (res.data && res.data.users) || [];
    users.push(...batch);
    if (batch.length < perPage) break;
  }
  return users;
}

async function deleteAllRows(client, table, column, optional) {
  const listed = await client.from(table).select(column, { count: 'exact', head: true });
  if (listed.error) {
    if (optional && missingRelation(listed.error)) return { skipped: true, count: 0 };
    throw listed.error;
  }
  const count = listed.count || 0;
  if (!count) return { skipped: false, count: 0 };
  const deleted = await client.from(table).delete().not(column, 'is', null);
  if (deleted.error) {
    if (optional && missingRelation(deleted.error)) return { skipped: true, count: 0 };
    throw deleted.error;
  }
  return { skipped: false, count };
}

async function clearBookingAliases(admin) {
  if (!admin || typeof admin.schema !== 'function') return;
  try {
    const client = admin.schema('temporu_team_private');
    const listed = await client.from('booking_aliases').select('slug', { count: 'exact', head: true });
    if (listed.error) return;
    if (!listed.count) return;
    await client.from('booking_aliases').delete().not('slug', 'is', null);
  } catch (_err) {
    /* El esquema privado puede no estar expuesto. */
  }
}

export function resetSummary(deletedBusinesses, deletedUsers) {
  const biz = deletedBusinesses === 1 ? '1 negocio' : deletedBusinesses + ' negocios';
  const accounts = deletedUsers === 1 ? '1 cuenta de prueba' : deletedUsers + ' cuentas de prueba';
  return 'Se borraron ' + biz + ' y ' + accounts + '. Tu cuenta master sigue intacta.';
}

export async function resetPruebas(admin, masterUserId) {
  if (!masterUserId) {
    return { ok: false, message: 'No se pudo comprobar la cuenta master.' };
  }

  const mastersRes = await admin.from('platform_masters').select('email');
  if (mastersRes.error) {
    return { ok: false, message: 'No se pudo leer la lista de masters.' };
  }
  const masterEmails = (mastersRes.data || []).map((row) => normalizeEmail(row && row.email)).filter(Boolean);

  let users;
  try {
    users = await listAllAuthUsers(admin);
  } catch (_err) {
    return { ok: false, message: 'No se pudieron leer las cuentas.' };
  }

  const protectedIds = protectedIdsFromMasters({ masterUserId, masterEmails, users });
  const emailSet = new Set(masterEmails);

  let deletedBusinesses = 0;
  try {
    for (const step of RESET_TABLES) {
      const result = await deleteAllRows(admin, step.table, step.column, step.optional);
      if (step.table === 'businesses') deletedBusinesses = result.count;
    }
    await clearBookingAliases(admin);
  } catch (_err) {
    return { ok: false, message: 'No se pudieron borrar los negocios de prueba.' };
  }

  let deletedUsers = 0;
  for (const user of users) {
    if (isProtectedUser(user, protectedIds, emailSet)) continue;
    const del = await admin.auth.admin.deleteUser(user.id);
    if (del.error) {
      return {
        ok: false,
        message: 'Se borraron los negocios, pero no se pudieron borrar todas las cuentas de prueba.',
        deletedBusinesses,
        deletedUsers,
      };
    }
    deletedUsers += 1;
  }

  return { ok: true, deletedBusinesses, deletedUsers };
}
