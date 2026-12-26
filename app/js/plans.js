/** Planes como permisos. Pago anual en MXN; no se cobra dentro de la app. */

export const PLANS = [
  {
    id: 'solo',
    name: 'Solo',
    italic: false,
    priceLabel: '$3,500',
    summary: 'Para quien trabaja solo.',
    points: ['1 persona en la agenda', 'Página para que agenden tus clientes'],
    maxStaff: 1,
    branches: false,
    autoReminders: false,
  },
  {
    id: 'barberia',
    name: 'Team',
    italic: false,
    priceLabel: '$4,500',
    summary: 'Para un equipo chico.',
    points: ['Hasta 4 personas en la agenda', 'Página para que agenden tus clientes'],
    maxStaff: 4,
    branches: false,
    autoReminders: false,
  },
  {
    id: 'pro',
    name: 'Pro',
    italic: true,
    priceLabel: '$5,500',
    summary: 'Para cuando el negocio crezca.',
    points: [
      'Personas sin límite',
      'Varias sucursales, próximamente',
    ],
    maxStaff: Infinity,
    branches: 'proximamente',
    autoReminders: false,
  },
];

export function getPlan(id) {
  return PLANS.find((p) => p.id === id) || PLANS[0];
}

export function planNameHtml(plan) {
  const p = typeof plan === 'string' ? getPlan(plan) : plan;
  return p.italic ? '<i>' + p.name + '</i>' : p.name;
}

/** Misma frase que la página pública de precios: pago anual en MXN. */
export function planPriceLine(plan) {
  const p = typeof plan === 'string' ? getPlan(plan) : plan;
  return 'Pago anual de ' + p.priceLabel + ' MXN';
}

/** Nunca se bloquea el acceso: si el plan está en pausa, solo se consulta. */
export function isReadOnly(business, today) {
  if (!business) return false;
  if (business.planStatus === 'consulta') return true;
  if (business.planExpiresAt && business.planExpiresAt < today) return true;
  return false;
}

export function staffRoom(planId, activeCount) {
  const max = getPlan(planId).maxStaff;
  if (max === Infinity) return Infinity;
  return Math.max(0, max - activeCount);
}
