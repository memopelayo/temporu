import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlan, staffRoom } from '../app/js/plans.js';
import { planFits } from '../app/js/team/onboarding.js';

const adminSrc = readFileSync(new URL('../app/js/admin.js', import.meta.url), 'utf8');
const homeSrc = adminSrc.slice(adminSrc.indexOf('function renderHome()'), adminSrc.indexOf('function render()'));
const setPlanSrc = adminSrc.slice(adminSrc.indexOf('function restorePlanSelector('), adminSrc.indexOf('function askRemove('));

test('downgrade guard rejects a multi-person business moving to a smaller plan', () => {
  assert.equal(planFits('solo', 3, 'self'), false);
  assert.equal(staffRoom('solo', 3), 0);
  assert.equal(3 > getPlan('solo').maxStaff, true);

  assert.equal(planFits('barberia', 5, 'self'), false);
  assert.equal(staffRoom('barberia', 5), 0);
  assert.equal(5 > getPlan('barberia').maxStaff, true);

  assert.equal(planFits('barberia', 3, 'self'), true);
  assert.equal(planFits('pro', 5, 'self'), true);
  assert.equal(planFits('solo', 1, 'self'), true);

  assert.match(setPlanSrc, /data\.load\(/);
  assert.match(setPlanSrc, /planFits\(/);
  assert.match(setPlanSrc, /staffRoom\(/);
  assert.match(setPlanSrc, /personas activas/);
  assert.match(setPlanSrc, /desactiva el equipo excedente/);
  assert.match(setPlanSrc, /restorePlanSelector/);
  const guardAt = setPlanSrc.indexOf('planFits(');
  const saveAt = setPlanSrc.indexOf('data.setBusinessPlan(');
  assert.ok(guardAt >= 0 && saveAt > guardAt, 'setPlan must check team size before saving');
});

test('master list selector shows Team for internal plan id barberia', () => {
  assert.match(homeSrc, /p\.id === 'barberia' \? 'Team'/);
  assert.match(homeSrc, /data-testid="plan-select"/);
  assert.equal(getPlan('barberia').id, 'barberia');
  assert.doesNotMatch(homeSrc, />Equipo</);
});

test('master list uses pause and reactivate business wording', () => {
  assert.match(homeSrc, /Pausar negocio/);
  assert.match(homeSrc, /Reactivar negocio/);
  assert.match(homeSrc, /· pausado/);
  assert.doesNotMatch(homeSrc, /Poner en modo consulta/);
  assert.doesNotMatch(homeSrc, /Reactivar plan/);
  assert.doesNotMatch(homeSrc, /· modo consulta/);
  assert.match(adminSrc, /planStatus === 'consulta'/);
  assert.match(adminSrc, /'activo'/);
  assert.match(adminSrc, /'consulta'/);
});
