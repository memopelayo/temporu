import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  RESET_CONFIRM,
  RESET_TABLES,
  confirmExact,
  isProtectedUser,
  listAllAuthUsers,
  protectedIdsFromMasters,
  resetPruebas,
  resetSummary,
} from '../supabase/functions/_shared/master-reset-pruebas.mjs';

const fnSrc = readFileSync(new URL('../supabase/functions/master-reset-pruebas/index.ts', import.meta.url), 'utf8');
const adminSrc = readFileSync(new URL('../app/js/admin.js', import.meta.url), 'utf8');
const altaSrc = readFileSync(new URL('../alta/index.html', import.meta.url), 'utf8');
const migrationSrc = readFileSync(new URL('../supabase/migrations/20261227181849_restore_service_role_table_grants.sql', import.meta.url), 'utf8');
const homeSrc = adminSrc.slice(adminSrc.indexOf('function renderHome()'), adminSrc.indexOf('function render()'));

function makeAdmin({ masters = [{ email: 'master@ejemplo.com' }], users = [], tables = {}, aliasesError = null } = {}) {
  const deletedUsers = [];
  const deletedTables = [];
  const state = {
    appointments: tables.appointments ?? 2,
    blocks: tables.blocks ?? 1,
    clients: tables.clients ?? 1,
    services: tables.services ?? 2,
    staff: tables.staff ?? 2,
    business_members: tables.business_members ?? 2,
    alta_clientes: tables.alta_clientes ?? 1,
    businesses: tables.businesses ?? 2,
    booking_aliases: tables.booking_aliases ?? 2,
  };

  function from(table) {
    return {
      select(_column, opts) {
        if (table === 'platform_masters') {
          return Promise.resolve({ data: masters, error: null });
        }
        if (!(table in state) && table !== 'admin_invitations') {
          return Promise.resolve({ data: null, error: { message: 'Could not find the table ' + table }, count: 0 });
        }
        if (table === 'admin_invitations') {
          return Promise.resolve({ data: null, error: { message: 'Could not find the table public.admin_invitations', code: 'PGRST205' }, count: 0 });
        }
        const count = state[table] || 0;
        if (opts && opts.head) return Promise.resolve({ data: null, error: null, count });
        return Promise.resolve({ data: [], error: null, count });
      },
      delete() {
        return {
          not() {
            if (table === 'admin_invitations') {
              return Promise.resolve({ error: { message: 'Could not find the table public.admin_invitations', code: 'PGRST205' } });
            }
            deletedTables.push(table);
            const count = state[table] || 0;
            state[table] = 0;
            return Promise.resolve({ error: null, count });
          },
        };
      },
    };
  }

  return {
    deletedUsers,
    deletedTables,
    state,
    from,
    schema(name) {
      assert.equal(name, 'temporu_team_private');
      return {
        from(table) {
          assert.equal(table, 'booking_aliases');
          return {
            select() {
              if (aliasesError) return Promise.resolve({ error: aliasesError, count: 0 });
              return Promise.resolve({ error: null, count: state.booking_aliases });
            },
            delete() {
              return {
                not() {
                  deletedTables.push('booking_aliases');
                  state.booking_aliases = 0;
                  return Promise.resolve({ error: null });
                },
              };
            },
          };
        },
      };
    },
    auth: {
      admin: {
        async listUsers({ page, perPage }) {
          const start = (page - 1) * perPage;
          return { data: { users: users.slice(start, start + perPage) }, error: null };
        },
        async deleteUser(id) {
          deletedUsers.push(id);
          return { data: { user: { id } }, error: null };
        },
      },
    },
  };
}

test('confirmExact only accepts the exact word BORRAR', () => {
  assert.equal(RESET_CONFIRM, 'BORRAR');
  assert.equal(confirmExact({ confirm: 'BORRAR' }), true);
  assert.equal(confirmExact({ confirm: 'borrar' }), false);
  assert.equal(confirmExact({ confirm: ' BORRAR' }), false);
  assert.equal(confirmExact({ confirm: 'BORRAR ' }), false);
  assert.equal(confirmExact({}), false);
  assert.equal(confirmExact(null), false);
  assert.match(fnSrc, /requireMaster\(req\)/);
  assert.match(fnSrc, /confirmExact\(body\)/);
  assert.match(fnSrc, /Escribe BORRAR para confirmar/);
  assert.match(fnSrc, /400/);
});

test('master accounts stay protected by email and by the current session id', () => {
  const users = [
    { id: 'master-1', email: 'master@ejemplo.com' },
    { id: 'master-2', email: 'otra-master@ejemplo.com' },
    { id: 'client-1', email: 'cliente@ejemplo.com' },
  ];
  const ids = protectedIdsFromMasters({
    masterUserId: 'master-1',
    masterEmails: ['master@ejemplo.com', 'otra-master@ejemplo.com'],
    users,
  });
  assert.equal(ids.has('master-1'), true);
  assert.equal(ids.has('master-2'), true);
  assert.equal(ids.has('client-1'), false);
  assert.equal(isProtectedUser(users[0], ids, ['master@ejemplo.com']), true);
  assert.equal(isProtectedUser(users[1], ids, ['otra-master@ejemplo.com']), true);
  assert.equal(isProtectedUser(users[2], ids, ['master@ejemplo.com']), false);
  assert.equal(isProtectedUser({ id: 'session-only' }, new Set(['session-only']), []), true);
});

test('listAllAuthUsers pages until a short page arrives', async () => {
  const pages = [];
  const admin = {
    auth: {
      admin: {
        async listUsers({ page, perPage }) {
          pages.push({ page, perPage });
          if (page === 1) return { data: { users: Array.from({ length: 1000 }, (_, i) => ({ id: 'u' + i })) }, error: null };
          return { data: { users: [{ id: 'last' }] }, error: null };
        },
      },
    },
  };
  const users = await listAllAuthUsers(admin);
  assert.equal(users.length, 1001);
  assert.deepEqual(pages, [{ page: 1, perPage: 1000 }, { page: 2, perPage: 1000 }]);
});

test('resetPruebas deletes businesses in foreign-key order and never deletes masters', async () => {
  const admin = makeAdmin({
    masters: [{ email: 'master@ejemplo.com' }, { email: 'otra-master@ejemplo.com' }],
    users: [
      { id: 'master-1', email: 'master@ejemplo.com' },
      { id: 'master-2', email: 'otra-master@ejemplo.com' },
      { id: 'client-1', email: 'cliente@ejemplo.com' },
      { id: 'client-2', email: 'otro@ejemplo.com' },
    ],
  });
  const result = await resetPruebas(admin, 'master-1');
  assert.equal(result.ok, true);
  assert.equal(result.deletedBusinesses, 2);
  assert.equal(result.deletedUsers, 2);
  assert.deepEqual(admin.deletedUsers, ['client-1', 'client-2']);
  assert.deepEqual(
    admin.deletedTables.filter((name) => name !== 'booking_aliases'),
    RESET_TABLES.filter((step) => !step.optional).map((step) => step.table),
  );
  assert.equal(admin.deletedTables.includes('booking_aliases'), true);
  assert.equal(admin.deletedUsers.includes('master-1'), false);
  assert.equal(admin.deletedUsers.includes('master-2'), false);
});

test('resetPruebas still protects the current master if platform_masters is empty', async () => {
  const admin = makeAdmin({
    masters: [],
    users: [
      { id: 'master-1', email: 'master@ejemplo.com' },
      { id: 'client-1', email: 'cliente@ejemplo.com' },
    ],
    tables: { businesses: 1, appointments: 0, blocks: 0, clients: 0, services: 0, staff: 0, business_members: 0, alta_clientes: 0, booking_aliases: 0 },
  });
  const result = await resetPruebas(admin, 'master-1');
  assert.equal(result.ok, true);
  assert.deepEqual(admin.deletedUsers, ['client-1']);
});

test('reset summary uses natural Mexican Spanish and the master panel stays gated', () => {
  assert.equal(resetSummary(1, 1), 'Se borraron 1 negocio y 1 cuenta de prueba. Tu cuenta master sigue intacta.');
  assert.equal(resetSummary(3, 4), 'Se borraron 3 negocios y 4 cuentas de prueba. Tu cuenta master sigue intacta.');
  assert.match(homeSrc, /renderResetPruebas\(\)/);
  assert.match(adminSrc, /data.kind !== 'supabase'/);
  assert.match(adminSrc, /Herramienta temporal de pruebas/);
  assert.match(adminSrc, /Solo para pruebas. Se quitará antes de salir a producción comercial./);
  assert.match(adminSrc, /Borrar todos los negocios y cuentas de prueba/);
  assert.match(adminSrc, /resetConfirm === 'BORRAR'/);
  assert.match(altaSrc, /admin\.js\?v=[a-f0-9]{10}/);
  assert.match(altaSrc, /styles\.css\?v=[a-f0-9]{10}/);
});

test('repo migration restores service_role grants on every current public table', () => {
  for (const table of [
    'public.businesses',
    'public.business_members',
    'public.staff',
    'public.services',
    'public.appointments',
    'public.blocks',
    'public.clients',
    'public.alta_clientes',
    'public.platform_masters',
  ]) {
    assert.match(migrationSrc, new RegExp(table.replace('.', '\\.')));
  }
  assert.match(migrationSrc, /GRANT SELECT, INSERT, UPDATE, DELETE ON/);
  assert.match(migrationSrc, /TO service_role/);
  assert.doesNotMatch(migrationSrc, /admin_invitations TO service_role/);
});
