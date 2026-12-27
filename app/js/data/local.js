/**
 * Adaptador localStorage. Un negocio por llave, índice aparte.
 * Síncrono por dentro, async por fuera para poder cambiarlo por Supabase.
 */
const INDEX_KEY = 'agenda-citas-v1:index';
const BIZ_PREFIX = 'agenda-citas-v1:biz:';

function readIndex() {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (!raw) return { businesses: [], activeId: null };
    const o = JSON.parse(raw);
    if (!o || !Array.isArray(o.businesses)) return { businesses: [], activeId: null };
    return o;
  } catch (e) {
    return { businesses: [], activeId: null };
  }
}

function writeIndex(idx) {
  localStorage.setItem(INDEX_KEY, JSON.stringify(idx));
}

export function createLocalAdapter() {
  return {
    kind: 'local',

    async list() {
      return readIndex().businesses.slice();
    },

    async load(idOrSlug) {
      if (!idOrSlug) return null;
      const idx = readIndex();
      const meta = idx.businesses.find((b) => b.id === idOrSlug || b.slug === idOrSlug);
      const id = meta ? meta.id : idOrSlug;
      try {
        const raw = localStorage.getItem(BIZ_PREFIX + id);
        if (!raw) return null;
        const state = JSON.parse(raw);
        if (!state || !state.business) return null;
        return state;
      } catch (e) {
        return null;
      }
    },

    async loadActive() {
      const idx = readIndex();
      if (!idx.activeId) return null;
      return this.load(idx.activeId);
    },

    async save(state) {
      if (!state || !state.business || !state.business.id) {
        throw new Error('El negocio no tiene id');
      }
      const b = state.business;
      b.updatedAt = new Date().toISOString();
      localStorage.setItem(BIZ_PREFIX + b.id, JSON.stringify(state));
      const idx = readIndex();
      const meta = {
        id: b.id,
        slug: b.slug,
        name: b.name,
        giroId: b.giroId,
        plan: b.plan,
        planStatus: b.planStatus || 'activo',
        updatedAt: b.updatedAt,
      };
      const i = idx.businesses.findIndex((x) => x.id === b.id);
      if (i >= 0) idx.businesses[i] = meta;
      else idx.businesses.push(meta);
      idx.activeId = b.id;
      writeIndex(idx);
      return state;
    },

    async setActive(id) {
      const idx = readIndex();
      idx.activeId = id || null;
      writeIndex(idx);
    },

    async remove(id) {
      localStorage.removeItem(BIZ_PREFIX + id);
      const idx = readIndex();
      idx.businesses = idx.businesses.filter((b) => b.id !== id);
      if (idx.activeId === id) idx.activeId = idx.businesses.length ? idx.businesses[0].id : null;
      writeIndex(idx);
    },

    async findByCode(code) {
      const idx = readIndex();
      for (let i = 0; i < idx.businesses.length; i++) {
        const state = await this.load(idx.businesses[i].id);
        if (!state) continue;
        const appt = (state.appointments || []).find((a) => a.code === code);
        if (appt) return { state, appt };
      }
      return null;
    },

    async slugTaken(slug, exceptId) {
      const idx = readIndex();
      return idx.businesses.some((b) => b.slug === slug && b.id !== exceptId);
    },

    async setBusinessPlan(id, plan, status) {
      const state = await this.load(id);
      if (!state) throw new Error('No se pudo guardar este negocio.');
      state.business.plan = plan;
      state.business.planStatus = status === 'consulta' ? 'consulta' : 'activo';
      return this.save(state);
    },

    async resetMasterPruebas() {
      return { ok: false, message: 'Esta herramienta solo funciona con la cuenta master en línea.' };
    },
  };
}
