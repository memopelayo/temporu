/** Permisos de administrador con texto humano para invitar y editar. */

export const permissionLabels = Object.freeze({
  'agenda.view': 'Consultar agenda',
  'agenda.manage': 'Gestionar citas',
  'availability.manage': 'Gestionar horarios y bloqueos',
  'clients.manage': 'Gestionar clientes',
  'professionals.manage': 'Editar profesionales',
  'professionals.disable': 'Desactivar profesionales',
  'services.manage': 'Gestionar servicios',
  'prices.manage': 'Cambiar precios',
  'finance.income': 'Ver importes de las citas',
  'finance.reports': 'Consultar reportes financieros',
  'business.profile': 'Editar perfil del negocio',
  'business.brand': 'Editar marca y logo',
});

export const permissionDescriptions = Object.freeze({
  'agenda.view': 'Puede ver las citas del día y de la semana.',
  'agenda.manage': 'Puede anotar, mover o cancelar citas.',
  'availability.manage': 'Puede cambiar horarios, comidas y bloqueos.',
  'clients.manage': 'Puede ver y actualizar la lista de clientes.',
  'professionals.manage': 'Puede agregar o editar a quien atiende.',
  'professionals.disable': 'Puede pausar a una persona para que no le agenden.',
  'services.manage': 'Puede agregar o cambiar servicios y duraciones.',
  'prices.manage': 'Puede cambiar los precios que ven los clientes.',
  'finance.income': 'Puede ver cuánto vale cada cita. Pide verificación extra.',
  'finance.reports': 'Puede consultar reportes de dinero. Pide verificación extra.',
  'business.profile': 'Puede editar nombre, dirección y WhatsApp del negocio.',
  'business.brand': 'Puede cambiar color, logo y foto del local.',
});

export const DEFAULT_INVITE_PERMISSIONS = Object.freeze([
  'agenda.view',
  'agenda.manage',
  'clients.manage',
]);

export function permissionKeys() {
  return Object.keys(permissionLabels);
}

export function normalizePermissionList(raw) {
  const allowed = new Set(permissionKeys());
  const list = Array.isArray(raw) ? raw : [];
  const out = [];
  for (const key of list) {
    if (typeof key === 'string' && allowed.has(key) && !out.includes(key)) out.push(key);
  }
  return out;
}

export function permissionPickerHtml(selected, prefix) {
  const chosen = new Set(normalizePermissionList(selected && selected.length ? selected : DEFAULT_INVITE_PERMISSIONS));
  const name = prefix || 'perm';
  return '<div class="perm-list" data-perm-list="' + name + '">'
    + permissionKeys().map((key) => {
      const on = chosen.has(key);
      return '<label class="perm-item"><input type="checkbox" data-perm="' + key + '" ' + (on ? 'checked' : '') + '>'
        + '<span><b>' + permissionLabels[key] + '</b><small>' + permissionDescriptions[key] + '</small></span></label>';
    }).join('')
    + '</div>';
}

export function readPermissionPicker(root) {
  if (!root) return DEFAULT_INVITE_PERMISSIONS.slice();
  return normalizePermissionList(Array.from(root.querySelectorAll('[data-perm]:checked')).map((el) => el.getAttribute('data-perm')));
}
