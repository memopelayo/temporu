import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCode, codeOk, makeReferenceCode, appointmentReference } from '../app/js/util.js';
import { specialtiesForGiro } from '../app/js/specialties.js';
import { appointmentOriginLabel, detectBookingOrigin } from '../app/js/booking-origin.js';
import { buildTeam, onboardingDefaults, specialtyPicker, renderTeamFields } from '../app/js/team/onboarding.js';
import { renderOwnerTeam } from '../app/js/team/owner-panel.js';
import { getPlan } from '../app/js/plans.js';
import { mailNoteHtml } from '../app/js/alta-cuenta.js';

test('new appointment token is private and independent of the six-char reference; legacy 12-char links still validate', () => {
  const code = makeCode();
  const ref=makeReferenceCode();
  assert.match(code,/^[0-9A-F]{32}$/);
  assert.match(ref,/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  assert.equal(codeOk(ref),false);
  assert.equal(appointmentReference({code,referenceCode:ref}),ref);
  assert.equal(appointmentReference({code}), '');
  assert.equal(codeOk(code), true);
  assert.equal(codeOk('NW7GMFRNT5Y7'), true);
  assert.equal(codeOk('ABC'), false);
});

test('specialties follow the giro and Otro stays available', () => {
  assert.deepEqual(specialtiesForGiro('barberia'), ['Barbero', 'Barbera', 'Barbero de barba', 'Afeitador']);
  assert.equal(specialtiesForGiro('barberia').includes('Manicurista'), false);
  assert.equal(specialtiesForGiro('unas').includes('Barbero'), false);
  const html = specialtyPicker('', 'Barbero', 'barberia');
  assert.match(html, />Otro</);
  assert.doesNotMatch(html, /Manicurista/);
});

test('Team quota counts the attending owner and not the administrator', () => {
  const draft = { ...onboardingDefaults(), management: 'help', ownerAttends: true, ownerName: 'Dueño', adminName: 'Admin', adminEmail: 'admin@ejemplo.com' };
  const team = buildTeam(draft, [{ name: 'Paco' }, { name: 'Luis' }, { name: 'Ana' }], 'dueno@ejemplo.com');
  assert.equal(team.people.length, 4);
  assert.equal(getPlan('barberia').maxStaff, 4);
  assert.equal(getPlan('solo').maxStaff, 1);
  const fields = renderTeamFields(draft, 'Barbero', true, false, 'barberia');
  assert.match(fields, /Personas que atienden/);
  assert.match(fields, /Administrador/);
  assert.match(fields, /Puede ver las citas del día/);
});

test('Team owner panel hides a second invite and no longer says mail is disabled', () => {
  const html = renderOwnerTeam({
    roster: [{ id: '00000000-0000-4000-8000-000000000002', name: 'Memo', email: 'memo@ejemplo.com', suspended: false }],
    invites: [],
    allowNew: true,
  });
  assert.doesNotMatch(html, /data-ot-create/);
  assert.match(html, /Team admite un administrador/);
  const pending = renderOwnerTeam({
    roster: [],
    invites: [{ id: '00000000-0000-4000-8000-000000000003', name: 'Memo', email: 'memo@ejemplo.com', status: 'pending' }],
    allowNew: true,
  });
  assert.match(pending, /Copiar liga/);
  assert.match(pending, /invitación pendiente/);
  assert.doesNotMatch(pending, /No hay administradores/);
});

test('appointment origin label uses Cita web and the detected source', () => {
  assert.equal(appointmentOriginLabel('linea', 'unknown'), 'Cita web');
  assert.equal(appointmentOriginLabel('linea', 'facebook'), 'Cita web · Facebook');
  assert.equal(appointmentOriginLabel('linea', 'messenger'), 'Cita web · Facebook Messenger');
  assert.equal(detectBookingOrigin('https://messenger.com/t/1'), 'messenger');
});

test('alta mail note distinguishes disabled sending from a real error', () => {
  assert.match(mailNoteHtml({ sent: false, reason: 'not_configured' }, 'a@b.com'), /desactivado/);
  assert.match(mailNoteHtml({ sent: false, reason: 'error' }, 'a@b.com'), /No se pudo enviar/);
  assert.doesNotMatch(mailNoteHtml({ sent: false, reason: 'error' }, 'a@b.com'), /envío sigue apagado/);
});

test('confirmation email uses the six-character reference and a full private link, never a short link', async () => {
 const { renderCitaEmail } = await import('../supabase/functions/_shared/cita-correo.mjs');
 const token='0123456789ABCDEF0123456789ABCDEF';
 const input={code:token,referenceCode:'K7QP2M',businessName:'Negocio QA',clientName:'Cliente QA',date:'2027-01-05',start:'10:00',end:'10:30',durationMin:30,price:250};
 const mail=renderCitaEmail(input);
 assert.match(mail.text,/Referencia de cita\nK7QP2M/);
 assert.equal(mail.manageUrl,'https://temporu.com/cita.html?codigo='+token);
 assert.equal(renderCitaEmail({...input,code:'K7QP2M'}).manageUrl,'');
 assert.equal(renderCitaEmail({...input,code:'NW7GMFRNT5Y7'}).manageUrl,'https://temporu.com/cita.html?codigo=NW7GMFRNT5Y7');
});
