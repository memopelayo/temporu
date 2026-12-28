import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderResumenEmail } from '../supabase/functions/_shared/resumen-correo.mjs';
import { renderCitaEmail } from '../supabase/functions/_shared/cita-correo.mjs';
import { renderInviteMail } from '../supabase/functions/_shared/invite-correo.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function runCheck(script) {
  const run = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, (run.stderr || '') + (run.stdout || ''));
}

test('resumen, cita e invitación pasan sus checks de seguridad y diseño', () => {
  runCheck('supabase/functions/_shared/check-resumen-correo.mjs');
  runCheck('supabase/functions/_shared/check-cita-correo.mjs');
  runCheck('supabase/functions/_shared/check-invite-correo.mjs');
});

test('el resumen muestra ligas limpias y nunca la contraseña', () => {
  const mail = renderResumenEmail({
    giroId: 'barberia',
    name: 'Navaja Norte',
    email: 'cliente@ejemplo.com',
    password: 'ClaveDePrueba9',
    planId: 'barberia',
    ownerUrl: 'https://temporu.com/app/?n=navaja-norte',
    bookUrl: 'https://temporu.com/negocios/navaja-norte',
    hours: [{ dow: 1, open: '10:00', close: '20:00', closed: false }],
    staff: [{ name: 'Beto' }],
    services: [{ name: 'Corte clásico', durationMin: 45, price: 180 }],
  });
  const blob = mail.html + '\n' + mail.text;
  assert.equal(blob.includes('ClaveDePrueba9'), false);
  assert.match(mail.html, /Abrir mi agenda/);
  assert.match(mail.html, /Abrir liga de reservas/);
  assert.match(mail.html.replace(/<wbr>/g, ''), /temporu.com\/negocios\/navaja-norte/);
  assert.match(mail.text, /https:\/\/temporu.com\/negocios\/navaja-norte/);
});

test('la confirmación de cita y la invitación conservan texto plano y ligas', () => {
  const cita = renderCitaEmail({
    businessName: 'Navaja Norte',
    clientName: 'Ana',
    date: '2026-12-19',
    start: '16:00',
    code: 'AB23CD45EF67',
    referenceCode: 'K7QP2M',
  });
  assert.match(cita.text, /Cambiar horario o cancelar/);
  assert.match(cita.html, /Cambiar horario o cancelar/);
  const invite = renderInviteMail({
    businessName: 'Navaja Norte',
    adminName: 'Memo',
    link: 'https://temporu.com/app/?team=select',
  });
  assert.match(invite.text, /https:\/\/temporu.com\/app\/\?team=select/);
  assert.match(invite.html, /Abrir Temporu/);
});
