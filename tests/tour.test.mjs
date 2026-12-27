import test from 'node:test';
import assert from 'node:assert/strict';
import {
  availableTours,
  stepsForTour,
  canSeeTeamTour,
  emptyProgress,
  readProgress,
  writeProgress,
  markTour,
  progressSummary,
  shouldAutoStartIntro,
  storageKey,
  helpToursHtml,
  TOUR_SCHEMA_VERSION,
} from '../app/js/tour.js';

function memoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    map,
  };
}

const ownerSolo = { role: 'owner', plan: 'solo', surface: 'owner', userId: 'u1', businessId: 'b1' };
const ownerTeam = { role: 'owner', plan: 'barberia', surface: 'owner', userId: 'u1', businessId: 'b2' };
const adminLimited = {
  role: 'admin', plan: 'barberia', surface: 'admin', userId: 'a1', businessId: 'b2',
  permissions: ['agenda.view'],
};
const adminTeam = {
  role: 'admin', plan: 'barberia', surface: 'admin', userId: 'a1', businessId: 'b2',
  permissions: ['agenda.view', 'agenda.manage', 'professionals.manage', 'finance.reports'],
};

test('Solo owner gets 3 tours and a 4-step intro; Team owner gets 4 tours and a 5-step intro', () => {
  assert.deepEqual(availableTours(ownerSolo).map((t) => t.id), ['inicio', 'portada', 'agenda']);
  assert.equal(stepsForTour('inicio', ownerSolo).length, 4);
  assert.equal(canSeeTeamTour(ownerSolo), false);
  assert.deepEqual(availableTours(ownerTeam).map((t) => t.id), ['inicio', 'portada', 'agenda', 'equipo']);
  assert.equal(stepsForTour('inicio', ownerTeam).length, 5);
  assert.equal(stepsForTour('equipo', ownerSolo).length, 0);
  assert.ok(stepsForTour('portada', ownerTeam).length >= 6);
  assert.ok(stepsForTour('agenda', ownerTeam).length >= 6);
  assert.ok(stepsForTour('equipo', ownerTeam).length >= 6);
  assert.ok(stepsForTour('portada', ownerSolo).length >= 6);
  assert.equal(stepsForTour('equipo', ownerSolo).length, 0);
  assert.notEqual(stepsForTour('inicio', ownerSolo).length, stepsForTour('portada', ownerSolo).length);
});

test('admin tours follow real permissions and hide team tour without access', () => {
  assert.equal(canSeeTeamTour(adminLimited), false);
  assert.deepEqual(availableTours(adminLimited).map((t) => t.id), ['inicio', 'portada', 'agenda']);
  const inicio = stepsForTour('inicio', adminLimited);
  assert.ok(inicio.length <= 5);
  assert.ok(inicio.some((s) => s.id === 'agenda'));
  assert.equal(inicio.some((s) => s.id === 'servicios'), false);
  const staffAdmin = stepsForTour('inicio', adminTeam);
  assert.ok(staffAdmin.some((s) => s.id === 'equipo'));
  const noTeam = { ...adminLimited, plan: 'solo', permissions: ['agenda.view'] };
  assert.equal(canSeeTeamTour(noTeam), false);
  assert.equal(availableTours(noTeam).some((t) => t.id === 'equipo'), false);
});

test('progress is stored per user and business with a versioned JSON schema', () => {
  const storage = memoryStorage();
  const empty = readProgress(storage, 'u1', 'b1');
  assert.equal(empty.v, TOUR_SCHEMA_VERSION);
  assert.equal(empty.introSettled, false);
  assert.equal(shouldAutoStartIntro(empty), true);
  const saved = writeProgress(storage, markTour(empty, 'inicio', 'completed', '2026-12-26T00:00:00.000Z'));
  assert.equal(saved.tours.inicio.status, 'completed');
  assert.equal(saved.introSettled, true);
  const raw = JSON.parse(storage.getItem(storageKey('u1', 'b1')));
  assert.equal(raw.v, 1);
  assert.equal(raw.userId, 'u1');
  assert.equal(raw.businessId, 'b1');
  const other = readProgress(storage, 'u1', 'b2');
  assert.equal(other.tours.inicio.status, 'pending');
  const again = readProgress(storage, 'u1', 'b1');
  assert.equal(again.tours.inicio.status, 'completed');
  assert.equal(shouldAutoStartIntro(again), false);
});

test('skipping the intro settles auto-start without counting as completed', () => {
  const skipped = markTour(emptyProgress('u1', 'b1'), 'inicio', 'skipped', '2026-12-26T00:00:00.000Z');
  assert.equal(skipped.tours.inicio.status, 'skipped');
  assert.equal(skipped.introSettled, true);
  assert.equal(shouldAutoStartIntro(skipped), false);
  const summary = progressSummary(skipped, ownerTeam);
  assert.equal(summary.completed, 0);
  assert.equal(summary.total, 4);
  assert.equal(summary.percent, 0);
});

test('percentage uses only tours available for the plan and completed status', () => {
  let progress = emptyProgress('u1', 'b2');
  progress = markTour(progress, 'inicio', 'completed');
  const team = progressSummary(progress, ownerTeam);
  assert.equal(team.label, '1 de 4 recorridos completados');
  assert.equal(team.percent, 25);
  const solo = progressSummary(progress, ownerSolo);
  assert.equal(solo.label, '1 de 3 recorridos completados');
  assert.equal(solo.percent, 33);
  progress = markTour(progress, 'portada', 'completed');
  progress = markTour(progress, 'agenda', 'completed');
  progress = markTour(progress, 'equipo', 'completed');
  assert.equal(progressSummary(progress, ownerTeam).percent, 100);
  assert.equal(progressSummary(progress, ownerTeam).label, '4 de 4 recorridos completados');
});

test('help html keeps completed state, duration and start or repeat actions', () => {
  let progress = emptyProgress('u1', 'b2');
  progress = markTour(progress, 'inicio', 'completed');
  const html = helpToursHtml(progress, ownerTeam);
  assert.match(html, /1 de 4 recorridos completados/);
  assert.match(html, /Recorrido inicial/);
  assert.match(html, /Completado/);
  assert.match(html, /Pendiente/);
  assert.match(html, /~45 s/);
  assert.match(html, /tour-step-icon/);
  assert.match(html, /~2 min/);
  assert.match(html, /data-tour-start="inicio"/);
  assert.match(html, />Repetir</);
  assert.match(html, />Iniciar</);
  assert.doesNotMatch(html, /Equipo, permisos y estadísticas[\s\S]*Solo/);
  const soloHtml = helpToursHtml(progress, ownerSolo);
  assert.doesNotMatch(soloHtml, /data-tour-start="equipo"/);
});

test('corrupt storage falls back to empty progress', () => {
  const storage = memoryStorage({ [storageKey('u1', 'b1')]: '{nope' });
  const progress = readProgress(storage, 'u1', 'b1');
  assert.equal(progress.v, 1);
  assert.equal(progress.tours.inicio.status, 'pending');
});
