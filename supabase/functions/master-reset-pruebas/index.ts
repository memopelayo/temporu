/**
 * Herramienta temporal de pruebas. Solo la cuenta master puede usarla.
 * Pide confirm: "BORRAR". Borra negocios y cuentas que no son master.
 * No toca platform_masters ni la sesión master.
 */
import { corsOk, json } from '../_shared/http.js';
import { requireMaster } from '../_shared/master.js';
import { confirmExact, resetPruebas } from '../_shared/master-reset-pruebas.mjs';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOk();
  if (req.method !== 'POST') return json({ ok: false, message: 'No se pudo completar.' }, 405);

  const gate = await requireMaster(req);
  if (gate.error) return gate.error;

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch (_err) {
    return json({ ok: false, message: 'Escribe BORRAR para confirmar.' }, 400);
  }
  if (!confirmExact(body)) {
    return json({ ok: false, message: 'Escribe BORRAR para confirmar.' }, 400);
  }

  const result = await resetPruebas(gate.admin, gate.user.id);
  if (!result.ok) return json(result, 500);
  return json({
    ok: true,
    deletedBusinesses: result.deletedBusinesses,
    deletedUsers: result.deletedUsers,
  });
});
