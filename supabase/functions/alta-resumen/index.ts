/**
 * Arma el resumen del negocio y lo manda solo si el envío está activado.
 * Apagado por defecto: no llama a ningún proveedor y no incluye la contraseña.
 * No desplegar y no poner RESUMEN_EMAIL_ENABLED=true hasta tener un remitente.
 */
import { renderResumenEmail } from '../_shared/resumen-correo.mjs';
import { corsOk, json } from '../_shared/http.js';
import { requireMaster } from '../_shared/master.js';

const PUBLIC_ORIGIN = 'https://temporu.com';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOk();
  if (req.method !== 'POST') return json({ ok: false, message: 'No se pudo completar.' }, 405);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch (_err) {
    return json({ ok: false, message: 'No se pudo completar.' }, 400);
  }
  delete body.password;
  delete body.pass;

  const gate = await requireMaster(req);
  if (gate.error) return gate.error;

  const businessId = String(body.businessId || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(businessId)) {
    return json({ ok: false, message: 'Falta el negocio.' }, 400);
  }

  const loaded = await loadBusiness(gate.admin, businessId, gate.user.id);
  if (loaded.error) return loaded.error;

  let mail;
  try {
    mail = renderResumenEmail(loaded.payload);
  } catch (_err) {
    return json({ ok: false, sent: false, message: 'No se pudo armar el correo.' }, 500);
  }

  const enabled = Deno.env.get('RESUMEN_EMAIL_ENABLED') === 'true';
  const apiKey = Deno.env.get('RESEND_API_KEY') || '';
  const from = Deno.env.get('RESUMEN_EMAIL_FROM') || '';
  if (!enabled || !apiKey || !from) {
    return json({ ok: true, sent: false, reason: 'not_configured' });
  }

  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [loaded.payload.email],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    }),
  });
  if (!sent.ok) return json({ ok: true, sent: false, reason: 'provider_error' });
  return json({ ok: true, sent: true });
});

async function loadBusiness(admin, businessId, masterId) {
  const businessRes = await admin
    .from('businesses')
    .select('id, name, slug, giro_id, address, hours, created_by')
    .eq('id', businessId)
    .maybeSingle();
  if (businessRes.error || !businessRes.data) {
    return { error: json({ ok: false, message: 'No se pudo leer el negocio.' }, 404) };
  }
  const business = businessRes.data;
  if (business.created_by !== masterId) {
    return { error: json({ ok: false, message: 'Este negocio no lo diste de alta con esta cuenta.' }, 403) };
  }

  const memberRes = await admin
    .from('business_members')
    .select('user_id')
    .eq('business_id', businessId)
    .eq('role', 'owner')
    .maybeSingle();
  if (memberRes.error || !memberRes.data || memberRes.data.user_id === masterId) {
    return { error: json({ ok: false, message: 'El negocio no quedó a nombre del cliente.' }, 409) };
  }

  const owner = await admin.auth.admin.getUserById(memberRes.data.user_id);
  const email = owner.data && owner.data.user && owner.data.user.email;
  if (owner.error || !email) {
    return { error: json({ ok: false, message: 'No se pudo leer la cuenta del cliente.' }, 500) };
  }

  const [staffRes, serviceRes] = await Promise.all([
    admin.from('staff').select('name, active').eq('business_id', businessId).order('created_at'),
    admin.from('services').select('name, duration_min, price_mxn, active').eq('business_id', businessId).order('name'),
  ]);
  if (staffRes.error || serviceRes.error) {
    return { error: json({ ok: false, message: 'No se pudo leer el negocio.' }, 500) };
  }

  const slug = encodeURIComponent(business.slug || '');
  return {
    payload: {
      giroId: business.giro_id,
      name: business.name,
      email,
      address: business.address || '',
      hours: business.hours,
      staff: (staffRes.data || []).filter((row) => row.active !== false),
      services: (serviceRes.data || []).filter((row) => row.active !== false).map((row) => ({
        name: row.name,
        durationMin: row.duration_min,
        price: row.price_mxn,
      })),
      ownerUrl: PUBLIC_ORIGIN + '/app/?n=' + slug,
      bookUrl: PUBLIC_ORIGIN + '/reservar.html?n=' + slug,
    },
  };
}
