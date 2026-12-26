/**
 * Conexión pública del proyecto Temporu.
 * Aquí va la llave publishable, que el navegador puede ver.
 * Nunca pongas la llave service_role, una llave secret ni la contraseña de la base.
 * Si las dos casillas quedan vacías, la agenda vuelve a guardarse en este aparato.
 */
export const supabaseConfig = {
  businessMediaEnabled: false, // QA only after Worker, gateway, and serving are verified.
  url: 'https://akykvhposjgtfuferewp.supabase.co',
  anonKey: 'sb_publishable_W6yPvBKApa9VlEhbG7AQdQ_KWx2byiY',
};
