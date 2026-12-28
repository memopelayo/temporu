/**
 * Revisa el correo de confirmación y que el envío siga apagado
 * sin llaves. No llama a Brevo.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { renderCitaEmail } from './cita-correo.mjs';
import { citaEmailReady, citaSendPlan, deliverCitaEmail } from './cita-envio.mjs';

const secret = 'ClaveDePrueba9';
const failures = [];

function expect(cond, message) {
  if (!cond) failures.push(message);
}

const samples = {
  barberia: {
    giroId: 'barberia',
    businessName: 'Navaja Norte',
    address: 'Calle Ejemplo 120, Centro, Puebla',
    cancelHours: 2,
    clientName: 'Ana López',
    email: 'ana@ejemplo.com',
    whatsapp: '2221234567',
    businessWhatsapp: '2227654321',
    serviceName: 'Corte clásico',
    staffName: 'Beto',
    date: '2026-12-19',
    start: '16:00',
    end: '16:45',
    durationMin: 45,
    price: 180,
    code: 'AB23CD45EF67',
    password: secret,
    api_key: 'llave-que-no-va',
  },
  salon: {
    giroId: 'salon',
    businessName: 'Salón Alba',
    address: 'Avenida Ejemplo 18, Puebla',
    cancelHours: 1,
    clientName: 'Luz',
    email: 'luz@ejemplo.com',
    whatsapp: '2220001111',
    serviceName: 'Corte',
    staffName: 'Alba',
    date: '2026-12-21',
    start: '11:00',
    end: '11:50',
    durationMin: 50,
    price: 250,
    code: 'KL23MN45PQ67',
    password: secret,
  },
  unas: {
    giroId: 'unas',
    businessName: 'Estudio Lila',
    address: '',
    cancelHours: 3,
    clientName: 'Xime',
    email: 'xime@ejemplo.com',
    whatsapp: '2228887766',
    serviceName: 'Gel',
    staffName: 'Dani',
    date: '2026-12-20',
    start: '13:30',
    end: '14:50',
    durationMin: 80,
    price: 350,
    code: 'QR23ST45UV67',
    password: secret,
  },
};

for (const [id, sample] of Object.entries(samples)) {
  const mail = renderCitaEmail(sample);
  const blob = mail.subject + '\n' + mail.html + '\n' + mail.text;
  const url = 'https://temporu.com/cita.html?codigo=' + sample.code;
  const urlHits = blob.split(url).length - 1;
  expect(!blob.includes(secret), id + ' incluye la contraseña');
  expect(!blob.includes('llave-que-no-va'), id + ' incluye una llave');
  expect(mail.subject.includes(sample.businessName), id + ' no nombra el negocio');
  expect(blob.includes(sample.serviceName), id + ' no trae el servicio');
  expect(blob.includes(sample.email), id + ' no trae el correo');
  expect(blob.includes(sample.code), id + ' no trae el código');
  expect(blob.includes(url), id + ' no trae la liga');
  expect(urlHits >= 2, id + ' no tiene las dos ligas');
  expect(mail.html.includes('Cambiar horario o cancelar'), id + ' no ofrece cambiar y cancelar');
  expect(mail.html.includes('#F9F9F7') && mail.html.includes('#1B4332') && mail.html.includes('#B08948') && !mail.html.includes('.webp'), id + ' no trae los colores');
  expect(mail.html.includes('#E5E2D9'), id + ' no trae el borde cálido');
  expect(mail.html.includes('mail-ico-calendar.png') && mail.html.includes('mail-ico-clock.png') && !mail.html.includes('<svg'), id + ' no trae íconos PNG');
  expect(mail.html.includes('Plus Jakarta Sans') && mail.html.includes('-apple-system'), id + ' no trae la tipografía');
  expect(mail.html.includes('<i>WhatsApp</i>'), id + ' no marca WhatsApp');
  expect(mail.html.includes('viewport'), id + ' no está pensado para el teléfono');
  expect(!mail.html.includes('<López>') && !mail.html.includes('<script>'), id + ' deja HTML sin escapar');
  expect(mail.manageUrl === url, id + ' arma mal la liga');
  if (id === 'barberia') {
    expect(blob.includes('Sábado 19 de diciembre'), 'barbería no arma el día');
    expect(blob.includes('4:00 p.m.') && blob.includes('4:45 p.m.'), 'barbería no arma la hora');
    expect(blob.includes('Beto') && blob.includes('Calle Ejemplo 120'), 'barbería no trae persona ni dirección');
    expect(blob.includes('+52 222 123 4567'), 'barbería no trae el WhatsApp');
    expect(mail.html.includes('mascota-avisos-email.png') && mail.html.includes('logo-temporu-email.png'), 'barbería no cambia la mascota');
    expect(blob.includes('2 horas antes'), 'barbería no dice el plazo');
  }
  if (id === 'salon') {
    expect(blob.includes('Estilista'), 'salón no nombra a la estilista');
    expect(blob.includes('1 hora antes'), 'salón no dice el plazo de una hora');
    expect(mail.html.includes('mascota-avisos-email.png') && mail.html.includes('logo-temporu-email.png'), 'salón no cambia la mascota');
  }
  if (id === 'unas') {
    expect(blob.includes('Manicurista'), 'uñas no nombra a la manicurista');
    expect(!blob.includes('·  ·'), 'uñas inventa una dirección');
    expect(mail.html.includes('mascota-avisos-email.png') && mail.html.includes('logo-temporu-email.png'), 'uñas no cambia la mascota');
    expect(blob.includes('$350'), 'uñas no trae el precio');
  }
}

const nasty = renderCitaEmail(Object.assign({}, samples.barberia, {
  clientName: 'Ana <López>',
  serviceName: 'Corte <script>',
}));
expect(nasty.html.includes('Ana &lt;López&gt;'), 'no escapa el nombre');
expect(nasty.html.includes('Corte &lt;script&gt;'), 'no escapa el servicio');
expect(!nasty.html.includes('<López>') && !nasty.html.includes('<script>'), 'deja HTML del cliente');

const unsafe = renderCitaEmail(Object.assign({}, samples.unas, { code: 'corto' }));
expect(unsafe.manageUrl === '', 'un código corto no debe armar liga');
expect(!unsafe.html.includes('https://evil.example'), 'no debe aceptar otra liga');

const readyEnv = {
  CITA_EMAIL_ENABLED: 'true',
  BREVO_API_KEY: 'llave-de-prueba',
  BREVO_SENDER_EMAIL: 'citas@temporu.com',
  BREVO_SENDER_NAME: 'Temporu',
};
expect(citaEmailReady(readyEnv), 'con interruptor y llaves debería estar listo');
expect(!citaEmailReady({ BREVO_API_KEY: 'llave-de-prueba', BREVO_SENDER_EMAIL: 'citas@temporu.com' }), 'sin interruptor no está listo');
expect(!citaEmailReady({ CITA_EMAIL_ENABLED: 'true', BREVO_SENDER_EMAIL: 'citas@temporu.com' }), 'sin llave no está listo');
expect(!citaEmailReady({ RESUMEN_EMAIL_ENABLED: 'true', BREVO_API_KEY: 'llave-de-prueba', BREVO_SENDER_EMAIL: 'citas@temporu.com' }), 'el resumen del alta no prende este correo');

const row = { email: 'ana@ejemplo.com', status: 'confirmada', sentAt: null };
expect(citaSendPlan(row, {}).reason === 'not_configured', 'sin ambiente no se manda');
expect(citaSendPlan({ email: '', status: 'confirmada' }, readyEnv).reason === 'no_email', 'sin correo no se manda');
expect(citaSendPlan({ email: 'ana@ejemplo.com', status: 'cancelada' }, readyEnv).reason === 'cancelada', 'una cita cancelada no se confirma');
expect(citaSendPlan({ email: 'ana@ejemplo.com', status: 'confirmada', sentAt: '2026-12-18T00:00:00Z' }, readyEnv).reason === 'already_sent', 'no se repite');
expect(citaSendPlan(row, readyEnv).action === 'send', 'con todo listo sí se prepara el envío');

const calls = [];
const fakeOk = async (url, init) => {
  calls.push({ url, init });
  return { ok: true };
};
const sent = await deliverCitaEmail(renderCitaEmail(samples.barberia), 'Ana@Ejemplo.com', readyEnv, fakeOk);
expect(sent.sent === true && sent.reason === '', 'el envío de prueba no marcó enviado');
expect(calls.length === 1 && calls[0].url === 'https://api.brevo.com/v3/smtp/email', 'no llamó a Brevo');
const payload = JSON.parse(calls[0].init.body);
expect(payload.to[0].email === 'ana@ejemplo.com', 'no normalizó el destinatario');
expect(payload.sender.email === 'citas@temporu.com', 'no usó el remitente');
expect(payload.htmlContent.includes('Navaja Norte'), 'el cuerpo no es el de la cita');
expect(!JSON.stringify(sent).includes('llave-de-prueba'), 'la respuesta regresa la llave');
expect(calls[0].init.headers['api-key'] === 'llave-de-prueba', 'la llave no va en el encabezado de Brevo');

const quiet = [];
const held = await deliverCitaEmail(renderCitaEmail(samples.barberia), 'ana@ejemplo.com', {
  RESUMEN_EMAIL_ENABLED: 'true',
  BREVO_API_KEY: 'llave-de-prueba',
  BREVO_SENDER_EMAIL: 'citas@temporu.com',
}, async () => { quiet.push(1); return { ok: true }; });
expect(held.sent === false && held.reason === 'not_configured' && quiet.length === 0, 'el resumen del alta disparó este correo');

const bad = await deliverCitaEmail(renderCitaEmail(samples.barberia), 'ana@ejemplo.com', readyEnv, async () => ({ ok: false }));
expect(bad.sent === false && bad.reason === 'provider_error', 'un rechazo de Brevo no se notó');

const down = await deliverCitaEmail(renderCitaEmail(samples.barberia), 'ana@ejemplo.com', readyEnv, async () => { throw new Error('red'); });
expect(down.sent === false && down.reason === 'provider_error', 'una red caída no se notó');

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

const out = process.argv[2];
if (out) {
  mkdirSync(out, { recursive: true });
  const assetBase = process.argv[3] || 'https://temporu.com/app/assets/brand';
  for (const [id, sample] of Object.entries(samples)) {
    const mail = renderCitaEmail(sample, { assetBase });
    writeFileSync(out + '/' + id + '.html', mail.html);
    writeFileSync(out + '/' + id + '.txt', mail.subject + '\n\n' + mail.text);
  }
}

console.log('cita-correo ok');
