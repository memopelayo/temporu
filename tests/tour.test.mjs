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
  createTourHost,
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

function installTourDom() {
  const previous = {
    document: globalThis.document,
    window: globalThis.window,
    requestAnimationFrame: globalThis.requestAnimationFrame,
  };
  const clickHandlers = new WeakMap();

  function makeEl(tag) {
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      className: '',
      attrs: Object.create(null),
      children: [],
      parent: null,
      isConnected: false,
      _html: '',
      classList: {
        add(name) {
          const parts = el.className.split(/\s+/).filter(Boolean);
          if (!parts.includes(name)) parts.push(name);
          el.className = parts.join(' ');
        },
        remove(name) {
          el.className = el.className.split(/\s+/).filter((part) => part && part !== name).join(' ');
        },
      },
      setAttribute(key, value) { el.attrs[key] = String(value); },
      getAttribute(key) { return Object.prototype.hasOwnProperty.call(el.attrs, key) ? el.attrs[key] : null; },
      hasAttribute(key) { return Object.prototype.hasOwnProperty.call(el.attrs, key); },
      addEventListener(type, fn) { if (type === 'click') clickHandlers.set(el, fn); },
      removeEventListener(type) { if (type === 'click') clickHandlers.delete(el); },
      appendChild(child) {
        child.parent = el;
        child.isConnected = true;
        el.children.push(child);
        return child;
      },
      remove() {
        el.isConnected = false;
        if (el.parent) el.parent.children = el.parent.children.filter((child) => child !== el);
        el.parent = null;
      },
      contains(node) {
        if (node === el) return true;
        return el.children.some((child) => child === node || (child.contains && child.contains(node)));
      },
      closest(selector) {
        if (selector === 'button' && el.tagName === 'BUTTON') return el;
        return el.parent && typeof el.parent.closest === 'function' ? el.parent.closest(selector) : null;
      },
      querySelector(selector) { return findIn(el, selector); },
      getBoundingClientRect() {
        return { top: 96, left: 16, width: 220, height: 52, bottom: 148, right: 236 };
      },
    };
    Object.defineProperty(el, 'innerHTML', {
      get() { return el._html; },
      set(html) {
        el._html = String(html);
        el.children = parseTourMarkup(el, el._html);
      },
    });
    return el;
  }

  function parseTourMarkup(root, html) {
    const nodes = [];
    const buttonRe = /<button\b([^>]*)>/gi;
    let match;
    while ((match = buttonRe.exec(html))) {
      const button = makeEl('button');
      button.parent = root;
      button.isConnected = true;
      const attrRe = /([:@\w-]+)(?:="([^"]*)")?/g;
      let attr;
      while ((attr = attrRe.exec(match[1]))) {
        button.setAttribute(attr[1], attr[2] == null ? '' : attr[2]);
        if (attr[1] === 'class') button.className = attr[2] || '';
      }
      nodes.push(button);
    }
    if (html.includes('tour-card')) {
      const card = makeEl('div');
      card.className = 'tour-card';
      card.parent = root;
      card.isConnected = true;
      nodes.push(card);
    }
    return nodes;
  }

  function findIn(root, selector) {
    const all = [];
    (function walk(node) {
      all.push(node);
      (node.children || []).forEach(walk);
    }(root));
    if (selector === '.tour-card') {
      return all.find((node) => String(node.className || '').split(/\s+/).includes('tour-card')) || null;
    }
    const dataTour = selector.match(/^\[data-tour="([^"]+)"\]$/);
    if (dataTour) {
      return all.find((node) => node.getAttribute && node.getAttribute('data-tour') === dataTour[1]) || null;
    }
    return null;
  }

  const body = makeEl('body');
  body.isConnected = true;
  globalThis.document = {
    body,
    createElement: (tag) => makeEl(tag),
    querySelector: (selector) => findIn(body, selector),
  };
  globalThis.window = {
    innerWidth: 390,
    innerHeight: 844,
    scrollBy() {},
  };
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);

  return {
    tourRoot() {
      return body.children.find((child) => child.getAttribute && child.getAttribute('data-tour-root') === '1') || null;
    },
    click(attr) {
      const root = body.children.find((child) => child.getAttribute && child.getAttribute('data-tour-root') === '1');
      assert.ok(root, 'tour root should be mounted');
      const button = root.children.find((child) => child.hasAttribute && child.hasAttribute(attr));
      assert.ok(button, 'missing tour button ' + attr);
      const handler = clickHandlers.get(root);
      assert.equal(typeof handler, 'function');
      handler({ target: button });
    },
    restore() {
      globalThis.document = previous.document;
      globalThis.window = previous.window;
      globalThis.requestAnimationFrame = previous.requestAnimationFrame;
    },
  };
}

async function waitFor(check, label, timeoutMs = 2500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(label + ' timed out');
}

test('agenda tour cambios and whatsapp survive host refresh without looping', async () => {
  const dom = installTourDom();
  const storage = memoryStorage();
  const ui = { screen: 'agenda', draft: null };
  let host;
  let prepareRenders = 0;
  const ownerCtx = { ...ownerSolo, hasAppointments: true };

  function paint() {
    prepareRenders += 1;
    if (prepareRenders > 40) throw new Error('tour refresh loop');
    host.refresh();
  }

  try {
    host = createTourHost({
      storage,
      getContext: () => ownerCtx,
      navigate: async (step) => {
        if (!step || step.screen === 'detail') return;
        if (ui.screen !== step.screen) {
          ui.screen = step.screen;
          paint();
        }
      },
      openFirstAppointment: async () => {
        ui.draft = 'appt-1';
        ui.screen = 'detail';
        paint();
      },
    });

    const steps = stepsForTour('agenda', ownerCtx);
    assert.equal(steps[3].id, 'cambios');
    assert.equal(steps[4].id, 'whatsapp');
    assert.equal(steps[3].openFirstAppointment, true);
    assert.equal(steps[4].openFirstAppointment, true);

    await Promise.race([
      host.start('agenda'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('start hung')), 2500)),
    ]);
    await waitFor(() => /Paso 1 de/.test(dom.tourRoot() && dom.tourRoot().innerHTML), 'first agenda step');

    for (let i = 0; i < 3; i += 1) {
      const before = prepareRenders;
      dom.click('data-tour-next');
      await waitFor(() => {
        const html = dom.tourRoot() && dom.tourRoot().innerHTML;
        return html && html.includes('Paso ' + (i + 2) + ' de');
      }, 'advance to step ' + (i + 2));
      assert.ok(prepareRenders < before + 8, 'refresh loop while advancing');
    }

    assert.match(dom.tourRoot().innerHTML, /Cambios y cancelaciones/);
    assert.equal(ui.screen, 'detail');
    const afterCambios = prepareRenders;
    host.refresh();
    await waitFor(() => /Cambios y cancelaciones/.test(dom.tourRoot().innerHTML), 'cambios stays visible after refresh');
    assert.ok(prepareRenders <= afterCambios + 1, 'refresh on cambios must not re-enter prepare');

    dom.click('data-tour-next');
    await waitFor(() => /El botón de WhatsApp/.test(dom.tourRoot() && dom.tourRoot().innerHTML), 'whatsapp step');
    assert.equal(ui.screen, 'detail');
    host.refresh();
    await waitFor(() => /El botón de WhatsApp/.test(dom.tourRoot().innerHTML), 'whatsapp stays visible after refresh');
    assert.ok(prepareRenders < 20, 'whatsapp refresh loop');

    dom.click('data-tour-next');
    await waitFor(() => /Avisos y recordatorios/.test(dom.tourRoot() && dom.tourRoot().innerHTML), 'next after whatsapp');

    host.stop();
    ui.screen = 'agenda';
    ui.draft = null;
    await host.start('agenda');
    await waitFor(() => /Paso 1 de/.test(dom.tourRoot() && dom.tourRoot().innerHTML), 'restart for skip');
    for (let i = 0; i < 3; i += 1) {
      dom.click('data-tour-next');
      await waitFor(() => {
        const html = dom.tourRoot() && dom.tourRoot().innerHTML;
        return html && html.includes('Paso ' + (i + 2) + ' de');
      }, 'skip path step ' + (i + 2));
    }
    assert.match(dom.tourRoot().innerHTML, /Cambios y cancelaciones/);
    dom.click('data-tour-skip');
    await waitFor(() => host.isActive() === false, 'omitir closes the tour');
    assert.equal(readProgress(storage, ownerSolo.userId, ownerSolo.businessId).tours.agenda.status, 'skipped');

    ui.screen = 'agenda';
    ui.draft = null;
    await host.start('agenda');
    await waitFor(() => /Paso 1 de/.test(dom.tourRoot() && dom.tourRoot().innerHTML), 'restart for close');
    for (let i = 0; i < 4; i += 1) {
      dom.click('data-tour-next');
      await waitFor(() => {
        const html = dom.tourRoot() && dom.tourRoot().innerHTML;
        return html && html.includes('Paso ' + (i + 2) + ' de');
      }, 'close path step ' + (i + 2));
    }
    assert.match(dom.tourRoot().innerHTML, /El botón de WhatsApp/);
    dom.click('data-tour-close');
    await waitFor(() => host.isActive() === false, 'cerrar X closes the tour');
    assert.equal(host.isActive(), false);
  } finally {
    if (host) host.stop();
    dom.restore();
  }
});

test('Pro owner tour guides to global dashboard and locations without legacy Team limits', () => {
  const ctx={...ownerTeam,plan:'pro',online:true};
  const steps=stepsForTour('equipo',ctx);
  assert.ok(steps.some(s=>s.target==='[data-go="proSucursales"]'));
  assert.ok(steps.some(s=>s.target==='[data-go="proDashboard"]'));
  assert.ok(steps.every(s=>s.screen!=='administradores'&&!s.body.includes('cuatro activas')));
  assert.ok(steps.some(s=>s.body.includes('doce profesionales activos por sucursal')));
  assert.ok(stepsForTour('inicio',ctx).some(s=>s.target==='[data-go="proDashboard"]'));
});
