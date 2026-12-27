/** Especialidades sugeridas según el giro. "Otro" deja escribir una libre. */

export const SPECIALTIES_BY_GIRO = Object.freeze({
  barberia: Object.freeze(['Barbero', 'Barbera', 'Barbero de barba', 'Afeitador']),
  salon: Object.freeze(['Estilista', 'Colorista', 'Maquillista', 'Peinador', 'Especialista en cejas y pestañas']),
  unas: Object.freeze(['Manicurista', 'Pedicurista', 'Técnico de uñas', 'Nail artist']),
});

export function specialtiesForGiro(giroId, preferred) {
  const list = SPECIALTIES_BY_GIRO[giroId] || SPECIALTIES_BY_GIRO.barberia;
  const extra = String(preferred || '').trim();
  if (extra && !list.includes(extra)) return [extra, ...list];
  if (extra) return [extra, ...list.filter((item) => item !== extra)];
  return list.slice();
}
