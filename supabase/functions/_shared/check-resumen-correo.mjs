import { writeFileSync, mkdirSync } from 'node:fs';
import { renderResumenEmail } from './resumen-correo.mjs';

const hours = [
  { dow: 0, open: '10:00', close: '16:00', closed: true },
  { dow: 1, open: '10:00', close: '20:00', closed: false },
  { dow: 2, open: '10:00', close: '20:00', closed: false },
  { dow: 3, open: '10:00', close: '20:00', closed: false },
  { dow: 4, open: '10:00', close: '20:00', closed: false },
  { dow: 5, open: '10:00', close: '20:00', closed: false },
  { dow: 6, open: '10:00', close: '18:00', closed: false },
];

const samples = {
  barberia: {
    giroId: 'barberia',
    name: 'Navaja Norte',
    email: 'cliente@ejemplo.com',
    address: 'Calle Ejemplo 120, Centro, Puebla',
    password: 'ClaveDePrueba9',
    contraseña: 'ClaveDePrueba9',
    hours,
    staff: [{ name: 'Beto' }, { name: 'Chucho' }],
    services: [
      { name: 'Corte clásico', durationMin: 45, price: 180 },
      { name: 'Corte y barba', durationMin: 70, price: 280 },
      { name: 'Arreglo de barba', durationMin: 30, price: 130 },
    ],
    planId: 'barberia',
    ownerUrl: 'https://temporu.com/app/?n=navaja-norte',
    bookUrl: 'https://temporu.com/negocios/navaja-norte',
  },
  salon: {
    giroId: 'salon',
    name: 'Salón Alba',
    email: 'clienta@ejemplo.com',
    address: 'Avenida Ejemplo 18, Puebla',
    password: 'ClaveDePrueba9',
    hours,
    staff: [{ name: 'Alba' }],
    services: [
      { name: 'Corte', durationMin: 50, price: 250 },
      { name: 'Color', durationMin: 120, price: 900 },
    ],
    ownerUrl: 'https://temporu.com/app/?n=salon-alba',
    bookUrl: 'https://temporu.com/negocios/salon-alba',
  },
  unas: {
    giroId: 'unas',
    name: 'Estudio Lila',
    email: 'manos@ejemplo.com',
    address: '',
    password: 'ClaveDePrueba9',
    hours,
    staff: [{ name: 'Xime' }, { name: 'Dani' }, { name: 'Pau' }],
    services: [
      { name: 'Manicure', durationMin: 60, price: 220 },
      { name: 'Gel', durationMin: 80, price: 350 },
      { name: 'Nail art', durationMin: 30, price: 80 },
      { name: 'Retiro', durationMin: 25, price: 60 },
      { name: 'Pedicure', durationMin: 70, price: 280 },
      { name: 'Spa de manos', durationMin: 40, price: 180 },
      { name: 'Diseño extra', durationMin: 20, price: 50 },
      { name: 'French', durationMin: 55, price: 240 },
    ],
    ownerUrl: 'https://temporu.com/app/?n=estudio-lila',
    bookUrl: 'https://temporu.com/negocios/estudio-lila',
  },
};

const secret = 'ClaveDePrueba9';
const failures = [];

function expect(cond, message) {
  if (!cond) failures.push(message);
}

for (const [id, sample] of Object.entries(samples)) {
  const mail = renderResumenEmail(sample);
  const blob = mail.subject + '\n' + mail.html + '\n' + mail.text;
  expect(!blob.includes(secret), id + ' incluye la contraseña');
  expect(!/contraseña\s*[:=]/i.test(blob), id + ' etiqueta la contraseña');
  expect(blob.includes(sample.email), id + ' no trae la cuenta');
  expect(blob.includes(sample.ownerUrl), id + ' no trae la liga de administrador');
  expect(blob.includes(sample.bookUrl), id + ' no trae la liga de clientes');
  expect(blob.includes('lo puedes editar después'), id + ' no dice que se puede editar');
  expect(blob.includes('La contraseña no va en este correo'), id + ' no aclara que la contraseña no va');
  expect(blob.includes('en tu teléfono'), id + ' no dice que la contraseña se crea en el teléfono');
  expect(mail.html.includes('viewport'), id + ' no está pensado para el teléfono');
  expect(mail.html.includes('#F9F9F7') && mail.html.includes('#1B4332') && mail.html.includes('#B08948') && !mail.html.includes('.webp'), id + ' no trae los colores');
  expect(mail.html.includes('#E5E2D9'), id + ' no trae el borde cálido');
  expect(mail.html.includes('mail-ico-calendar.png') && mail.html.includes('mail-ico-link.png') && !mail.html.includes('<svg'), id + ' no trae íconos PNG');
  expect(mail.html.includes('mail-divider.png'), id + ' no trae el divisor fino');
  expect(mail.html.includes('#E07A5F'), id + ' no trae el coral de marca');
  expect(mail.html.includes('Plus Jakarta Sans'), id + ' no trae la tipografía');
  expect(mail.html.includes('-apple-system'), id + ' no trae el fallback de tipografía');
  expect(mail.html.includes('Abrir mi agenda'), id + ' no trae el botón del panel');
  expect(mail.html.includes('Abrir liga de reservas'), id + ' no trae el botón de la liga de clientes');
  expect(mail.html.includes('Tu panel de administración'), id + ' no nombra el panel');
  expect(mail.html.includes('Liga para compartir con tus clientes'), id + ' no nombra la liga para clientes');
  expect(mail.html.replace(/<wbr>/g, '').includes('temporu.com/negocios/'), id + ' no muestra la liga limpia');
  expect(!mail.html.includes('reservar.html?n='), id + ' todavía muestra la liga vieja');
  expect(blob.includes('nunca incluimos tu contraseña') || blob.includes('La contraseña no va'), id + ' no reitera que no hay contraseña');
  if (id === 'barberia') {
    expect(blob.includes('barberos'), 'barbería no nombra barberos');
    expect(blob.includes('Beto') && blob.includes('Chucho'), 'barbería no lista al equipo');
    expect(blob.includes('Calle Ejemplo 120'), 'barbería no trae la dirección');
    expect(blob.includes('Plan: Team'), 'barbería no nombra el plan Team');
    expect(!blob.includes('Plan: barberia'), 'barbería no debe mostrar el id interno del plan');
    expect(mail.html.includes('mascota-avisos-email.png') && mail.html.includes('logo-temporu-email.png'), 'barbería no cambia la mascota');
    expect(mail.html.includes('mascota-avisos-email.png') && mail.html.includes('logo-temporu-email.png'), 'barbería no trae la segunda pose');
  }
  if (id === 'salon') {
    expect(blob.includes('estilista'), 'salón no nombra a la estilista');
    expect(blob.includes('Quedó 1 estilista: Alba.'), 'salón no arma la frase del equipo');
    expect(mail.html.includes('mascota-avisos-email.png') && mail.html.includes('logo-temporu-email.png'), 'salón no cambia la mascota');
  }
  if (id === 'unas') {
    expect(blob.includes('manicuristas'), 'uñas no nombra manicuristas');
    expect(!blob.includes('Tu dirección quedó'), 'uñas inventa una dirección');
    expect(blob.includes('Y 2 más'), 'uñas no recorta los servicios');
    expect(mail.html.includes('mascota-avisos-email.png') && mail.html.includes('logo-temporu-email.png'), 'uñas no cambia la mascota');
  }
}

const noAddress = renderResumenEmail(Object.assign({}, samples.barberia, { address: '   ' }));
expect(!noAddress.html.includes('Tu dirección quedó'), 'dirección vacía no debería salir');

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

const out = process.argv[2];
if (out) {
  mkdirSync(out, { recursive: true });
  const assetBase = process.argv[3] || 'https://temporu.com/app/assets/brand';
  const extraHead = process.argv[4] || '';
  for (const [id, sample] of Object.entries(samples)) {
    const mail = renderResumenEmail(sample, { assetBase, extraHead });
    writeFileSync(out + '/' + id + '.html', mail.html);
    writeFileSync(out + '/' + id + '.txt', mail.subject + '\n\n' + mail.text);
  }
}

console.log('resumen-correo ok');
