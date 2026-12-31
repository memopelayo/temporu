/** Retired legacy endpoint. Keep a non-destructive response for cached clients. */
import { corsOk, json } from '../_shared/http.js';

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return corsOk();
  if (req.method !== 'POST') return json({ ok: false, message: 'Método no permitido.' }, 405);
  return json({ ok: false, message: 'El borrado masivo fue retirado. Usa la eliminación individual de negocios de prueba.' }, 410);
});
