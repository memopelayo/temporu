import { writeFileSync, mkdirSync } from 'node:fs';
import { renderInviteMail } from './invite-correo.mjs';

const secret = 'ClaveDePrueba9';
const failures = [];

function expect(cond, message) {
  if (!cond) failures.push(message);
}

const sample = {
  businessName: 'Navaja Norte',
  adminName: 'Memo',
  link: 'https://temporu.com/app/?team=select',
  password: secret,
};

const mail = renderInviteMail(sample);
const blob = mail.subject + '\n' + mail.html + '\n' + mail.text;
expect(!blob.includes(secret), 'incluye la contraseña');
expect(blob.includes('Navaja Norte'), 'no nombra el negocio');
expect(blob.includes(sample.link), 'no trae la liga');
expect(mail.html.includes('Abrir Temporu'), 'no trae el botón');
expect(mail.html.includes('viewport'), 'no está pensado para el teléfono');
expect(mail.html.includes('#F9F9F7') && mail.html.includes('#1B4332') && mail.html.includes('#B08948'), 'no trae los colores');
expect(mail.html.includes('#E5E2D9'), 'no trae el borde');
expect(mail.html.includes('mail-ico-shield.png') && !mail.html.includes('<svg'), 'no trae ícono PNG');
expect(mail.html.includes('Plus Jakarta Sans') && mail.html.includes('-apple-system'), 'no trae la tipografía');
expect(mail.html.includes('mascota-cafe-email.png') && mail.html.includes('logo-temporu-email.png'), 'no trae marca y mascota');
expect(mail.html.includes('nunca te pide tu contraseña') || blob.includes('nunca te pide tu contraseña'), 'no aclara que no pide contraseña');
expect(!mail.html.includes('word-break:break-all'), 'parte la liga de forma brusca');

const nasty = renderInviteMail({ businessName: 'Corte <script>', adminName: 'Ana <López>', link: sample.link });
expect(nasty.html.includes('Corte &lt;script&gt;'), 'no escapa el negocio');
expect(nasty.html.includes('Ana &lt;López&gt;'), 'no escapa el nombre');

const unsafe = renderInviteMail({ businessName: 'Navaja Norte', adminName: 'Memo', link: 'https://evil.example/app/' });
expect(!unsafe.html.includes('https://evil.example'), 'acepta una liga ajena');

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

const out = process.argv[2];
if (out) {
  mkdirSync(out, { recursive: true });
  const assetBase = process.argv[3] || 'https://temporu.com/app/assets/brand';
  const rendered = renderInviteMail(sample, { assetBase });
  writeFileSync(out + '/invite.html', rendered.html);
  writeFileSync(out + '/invite.txt', rendered.subject + '\n\n' + rendered.text);
}

console.log('invite-correo ok');
