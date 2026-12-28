/** Recorridos guiados de Temporu Negocios. Lógica pura + motor de spotlight en vanilla. */

import { ic } from './icons.js?v=9435651878';
import { esc } from './util.js?v=4eeeb7f0e3';

export const TOUR_SCHEMA_VERSION = 1;
export const TOUR_STORAGE_PREFIX = 'temporu.tours.v1:';
export const TEAM_PLANS = Object.freeze(['barberia', 'pro']);

export const TOUR_META = Object.freeze({
  inicio: {
    id: 'inicio',
    title: 'Recorrido inicial',
    blurb: 'Un paseo corto por lo que más vas a usar.',
    duration: '~45 s',
    icon: 'sparkle',
  },
  portada: {
    id: 'portada',
    title: 'Tu portada y enlace de reservas',
    blurb: 'Logo, foto del local y la liga para Instagram y WhatsApp.',
    duration: '~2 min',
    icon: 'storefront',
  },
  agenda: {
    id: 'agenda',
    title: 'Tu agenda día a día',
    blurb: 'Citas, cambios, cancelaciones, avisos y el botón de WhatsApp.',
    duration: '~2 min',
    icon: 'calendar-dots',
  },
  equipo: {
    id: 'equipo',
    title: 'Equipo, permisos y estadísticas',
    blurb: 'Quién atiende, quién administra y cómo va el negocio.',
    duration: '~2 min',
    icon: 'users',
  },
});

const STEP_ICONS = Object.freeze({
  agenda: 'calendar-dots',
  liga: 'link',
  servicios: 'tag',
  marca: 'storefront',
  equipo: 'users',
  portada: 'eye',
  logo: 'storefront',
  foto: 'eye',
  copiar: 'link',
  compartir: 'whatsapp-logo',
  vista: 'calendar-dots',
  nueva: 'calendar-plus',
  tarjeta: 'note-pencil',
  cambios: 'arrows-clockwise',
  whatsapp: 'whatsapp-logo',
  admins: 'lock',
  permisos: 'lock-simple',
  stats: 'chart-bar',
  negocio: 'storefront',
  horarios: 'clock',
  staff: 'users',
  reportes: 'chart-bar',
  acceso: 'user',
  cuidado: 'info',
  limite: 'lock',
});

const OWNER_PERMS = Object.freeze([
  'agenda.view', 'agenda.manage', 'availability.manage', 'clients.manage',
  'professionals.manage', 'professionals.disable', 'services.manage', 'prices.manage',
  'finance.income', 'finance.reports', 'business.profile', 'business.brand',
]);

export function isTeamPlan(plan) {
  return TEAM_PLANS.includes(plan);
}

export function permissionList(raw) {
  if (!raw) return [];
  if (raw instanceof Set) return [...raw];
  if (Array.isArray(raw)) return raw.filter((k) => typeof k === 'string');
  return [];
}

export function hasPerm(ctx, key) {
  if (!ctx) return false;
  if (ctx.role === 'owner') return true;
  return permissionList(ctx.permissions).includes(key);
}

export function canSeeTeamTour(ctx) {
  if (!ctx || !isTeamPlan(ctx.plan)) return false;
  if (ctx.role === 'owner') return true;
  return hasPerm(ctx, 'professionals.manage')
    || hasPerm(ctx, 'finance.reports');
}

export function normalizeContext(raw) {
  const src = raw || {};
  const role = src.role === 'admin' ? 'admin' : 'owner';
  const plan = typeof src.plan === 'string' && src.plan ? src.plan : 'solo';
  const permissions = role === 'owner' ? OWNER_PERMS.slice() : permissionList(src.permissions);
  return {
    role,
    plan,
    permissions,
    surface: src.surface === 'admin' ? 'admin' : 'owner',
    online: src.online === true,
    userId: String(src.userId || 'local'),
    businessId: String(src.businessId || 'negocio'),
    hasAppointments: src.hasAppointments === true,
  };
}

function ownerInicioSteps(ctx) {
  const steps = [
    {
      id: 'agenda',
      title: 'Tu agenda del día',
      body: 'Aquí ves las citas de hoy. Toca una para cambiarla o cancelarla, y usa Nueva cita si alguien te escribe o llega al local.',
      screen: 'agenda',
      target: '[data-tour="agenda-day"]',
    },
    {
      id: 'liga',
      title: 'Tu enlace de reservas',
      body: 'Copia tu liga y pégala en Instagram o WhatsApp. Tus clientes abren esa página y apartan solos, sin pedirte horario por mensaje.',
      screen: 'negocio',
      target: '[data-tour="booking-link"]',
    },
    {
      id: 'servicios',
      title: 'Servicios y horarios',
      body: 'En Servicios cambias precios y duraciones. En esta misma Configuración, más abajo, ajustas los horarios en que atiendes.',
      screen: 'ajustes',
      target: '[data-tour="services"]',
    },
    {
      id: 'marca',
      title: 'Logo y foto del local',
      body: 'Pon el logo y, si puedes, una foto del local. Así tu portada se ve tuya cuando alguien abre la liga.',
      screen: 'ajustes',
      target: '[data-tour="brand"]',
    },
  ];
  if (canSeeTeamTour(ctx)) {
    steps.push({
      id: 'equipo',
      title: 'Equipo y estadísticas',
      body: ctx.plan==='pro'&&ctx.online?'En Mi negocio abre Resumen global para comparar tus sucursales y consultar permisos.':'En Equipo ves quién atiende. En Estadísticas revisas cómo va el negocio. Si alguien te ayuda a administrar, los permisos están en Administradores.',
      screen: ctx.plan==='pro'&&ctx.online?'negocio':'resumen',
      target: ctx.plan==='pro'&&ctx.online?'[data-go="proDashboard"]':'[data-tour="stats"]',
    });
  }
  return steps;
}

function adminInicioSteps(ctx) {
  const steps = [];
  if (hasPerm(ctx, 'agenda.view')) {
    steps.push({
      id: 'agenda',
      title: 'La agenda del día',
      body: 'Aquí ves las citas de hoy. Si tienes permiso, puedes anotar una cita nueva o mover un horario.',
      screen: 'agenda',
      target: '[data-tour="agenda-day"]',
    });
  }
  if (hasPerm(ctx, 'services.manage') || hasPerm(ctx, 'prices.manage')) {
    steps.push({
      id: 'servicios',
      title: 'Servicios',
      body: 'Desde aquí revisas los servicios. Si te dieron permiso, también puedes ajustar precios y duraciones.',
      screen: 'agenda',
      target: '[data-tour="admin-services"]',
    });
  }
  if (hasPerm(ctx, 'availability.manage')) {
    steps.push({
      id: 'horarios',
      title: 'Horarios de atención',
      body: 'Aquí están los horarios y los bloqueos. Un cambio mal puesto cierra huecos, así que revísalo con calma.',
      screen: 'agenda',
      target: '[data-tour="admin-hours"]',
    });
  }
  if (hasPerm(ctx, 'business.brand') || hasPerm(ctx, 'business.profile')) {
    steps.push({
      id: 'marca',
      title: 'Portada del negocio',
      body: 'En Perfil y marca puedes cuidar el logo y los datos que ven tus clientes al abrir la liga.',
      screen: 'agenda',
      target: '[data-tour="admin-brand"]',
    });
  }
  if (canSeeTeamTour(ctx) && (hasPerm(ctx, 'professionals.manage') || hasPerm(ctx, 'finance.reports'))) {
    steps.push({
      id: 'equipo',
      title: 'Equipo y números',
      body: 'Si tienes permiso, aquí gestionas al equipo o consultas reportes. Solo ves lo que el dueño te autorizó.',
      screen: 'agenda',
      target: hasPerm(ctx, 'professionals.manage') ? '[data-tour="admin-staff"]' : '[data-tour="admin-finance"]',
    });
  }
  if (!steps.length) {
    steps.push({
      id: 'acceso',
      title: 'Tu acceso',
      body: 'Esta es tu entrada al negocio. Solo aparecen las herramientas que el dueño te dejó usar.',
      screen: 'agenda',
      target: '[data-tour="admin-home"]',
    });
  }
  return steps.slice(0, 5);
}

function ownerPortadaSteps() {
  return [
    {
      id: 'portada',
      title: 'Así te ven tus clientes',
      body: 'Esta es la liga pública. Ábrela cuando quieras ver la portada como la ve quien va a agendar.',
      screen: 'negocio',
      target: '[data-tour="booking-link"]',
    },
    {
      id: 'logo',
      title: 'El logo',
      body: 'Sube el logo del negocio. Se ve en la agenda y en la página donde tus clientes apartan.',
      screen: 'ajustes',
      target: '[data-tour="brand"]',
    },
    {
      id: 'foto',
      title: 'La foto del local',
      body: 'Una foto clara del local ayuda a que te reconozcan. Si todavía no hay foto, el logo ya da identidad a la portada.',
      screen: 'ajustes',
      target: '[data-tour="brand"]',
    },
    {
      id: 'copiar',
      title: 'Copia tu liga',
      body: 'Toca Copiar liga y pégala en Instagram, en tu estado de WhatsApp o en un mensaje.',
      screen: 'negocio',
      target: '[data-tour="copy-link"]',
    },
    {
      id: 'compartir',
      title: 'Compártela cuando quieras',
      body: 'La liga no cambia si no cambias el nombre corto. Guárdala y mándala cada vez que alguien pregunte cómo agendar.',
      screen: 'negocio',
      target: '[data-tour="booking-link"]',
    },
    {
      id: 'marca',
      title: 'WhatsApp del negocio',
      body: 'Si capturaste el WhatsApp del negocio, el cliente puede avisarte después de confirmar. Revísalo en Configuración.',
      screen: 'ajustes',
      target: '[data-tour="hours"]',
    },
  ];
}

function adminPortadaSteps(ctx) {
  const steps = [];
  if (hasPerm(ctx, 'business.brand') || hasPerm(ctx, 'business.profile')) {
    steps.push({
      id: 'marca',
      title: 'Perfil y marca',
      body: 'Aquí se cuida cómo se ve el negocio: nombre, logo y datos de la portada, según tus permisos.',
      screen: 'agenda',
      target: '[data-tour="admin-brand"]',
    });
    steps.push({
      id: 'logo',
      title: 'Logo y foto',
      body: 'Si puedes editar la marca, sube el logo y la foto del local para que la portada se vea completa.',
      screen: 'agenda',
      target: '[data-tour="admin-brand"]',
    });
  }
  steps.push({
    id: 'agenda',
    title: 'La agenda sigue igual',
    body: 'Aunque no compartas la liga, tu trabajo diario sigue en la agenda. El dueño es quien suele publicar el enlace.',
    screen: 'agenda',
    target: '[data-tour="agenda-day"]',
  });
  while (steps.length < 4) {
    steps.push({
      id: 'ayuda-' + steps.length,
      title: 'Pide apoyo si hace falta',
      body: 'Si no ves una opción, es porque tu permiso no la incluye. El dueño puede ampliarlo cuando lo necesite.',
      screen: 'agenda',
      target: '[data-tour="admin-home"]',
    });
  }
  return steps.slice(0, 5);
}

function ownerAgendaSteps(ctx) {
  const steps = [
    {
      id: 'vista',
      title: 'La vista del día',
      body: 'Cambia de día con las flechas. Cada tarjeta es una cita, con hora, servicio y quién atiende.',
      screen: 'agenda',
      target: '[data-tour="agenda-day"]',
    },
    {
      id: 'nueva',
      title: 'Nueva cita a mano',
      body: 'Si alguien te escribe o llega al local, toca Nueva cita, elige servicio, persona y hora. El fin se calcula solo.',
      screen: 'agenda',
      target: '[data-tour="new-appt"]',
    },
    {
      id: 'tarjeta',
      title: 'Abre una cita',
      body: ctx.hasAppointments
        ? 'Toca la cita para ver el detalle. Desde ahí cambias el horario o la cancelas si hace falta.'
        : 'Cuando haya citas, las abres desde esta lista. Si hoy está vacío, anota la primera con Nueva cita.',
      screen: 'agenda',
      target: ctx.hasAppointments ? '[data-tour="appt-card"]' : '[data-tour="agenda-day"]',
    },
    {
      id: 'cambios',
      title: 'Cambios y cancelaciones',
      body: ctx.hasAppointments
        ? 'Cambiar horario libera el hueco anterior. Cancelar deja la cita visible, marcada, para que no se te olvide.'
        : 'Cuando abras una cita vas a ver Cambiar horario y Cancelar. Nada se borra a escondidas.',
      screen: ctx.hasAppointments ? 'detail' : 'agenda',
      target: ctx.hasAppointments ? '[data-tour="appt-actions"]' : '[data-tour="new-appt"]',
      openFirstAppointment: ctx.hasAppointments,
    },
    {
      id: 'whatsapp',
      title: 'El botón de WhatsApp',
      body: ctx.hasAppointments
        ? 'Mandar confirmación abre WhatsApp con el mensaje ya escrito. Tú lo revisas y lo envías.'
        : 'Cuando la cita tenga WhatsApp, vas a ver el botón para mandar la confirmación con un toque.',
      screen: ctx.hasAppointments ? 'detail' : 'agenda',
      target: ctx.hasAppointments ? '[data-tour="wa-confirm"]' : '[data-tour="agenda-day"]',
      openFirstAppointment: ctx.hasAppointments,
    },
  ];
  steps.push({
    id: 'avisos',
    title: 'Avisos y recordatorios',
    body: 'En Avisos ves a quién le toca volver y puedes mandar el recordatorio por WhatsApp con un toque.',
    screen: 'avisos',
    target: '[data-tour="agenda-day"]',
  });
  return steps;
}

function adminAgendaSteps(ctx) {
  const steps = [];
  if (hasPerm(ctx, 'agenda.view')) {
    steps.push({
      id: 'vista',
      title: 'La agenda del día',
      body: 'Usa las flechas para cambiar de día. Cada cita muestra hora, servicio y quién atiende.',
      screen: 'agenda',
      target: '[data-tour="agenda-day"]',
    });
  }
  if (hasPerm(ctx, 'agenda.manage')) {
    steps.push({
      id: 'nueva',
      title: 'Anotar una cita',
      body: 'Si tienes permiso, Nueva cita te deja apartar un horario sin que el cliente entre a la página.',
      screen: 'agenda',
      target: '[data-tour="new-appt"]',
    });
    steps.push({
      id: 'cambios',
      title: 'Cambiar o cancelar',
      body: 'En cada cita puedes cambiar el horario o cancelarla, siempre que el dueño te haya dado ese permiso.',
      screen: 'agenda',
      target: '[data-tour="appt-card"]',
    });
  }
  steps.push({
    id: 'cuidado',
    title: 'Revisa antes de tocar',
    body: 'Un cambio de horario mueve el hueco. Si no estás seguro, actualiza la agenda y confirma con el dueño.',
    screen: 'agenda',
    target: '[data-tour="agenda-day"]',
  });
  while (steps.length < 4) {
    steps.push({
      id: 'extra-' + steps.length,
      title: 'Tu permiso manda',
      body: 'Si un botón no aparece, tu acceso no incluye esa acción. Pídele al dueño que lo revise.',
      screen: 'agenda',
      target: '[data-tour="admin-home"]',
    });
  }
  return steps.slice(0, 5);
}

function ownerEquipoSteps(ctx) {
  const steps = [
    {
      id: 'equipo',
      title: 'Quién atiende',
      body: ctx.plan==='pro'?'Aquí das de alta o pausas a las personas de esta sucursal. Pro admite hasta doce profesionales activos por sucursal.':'Aquí das de alta o pausas a las personas de la agenda. El plan Team deja hasta cuatro activas.',
      screen: 'equipo',
      target: '[data-tour="staff-list"]',
    },
  ];
  if (ctx.online) {
    steps.push({
      id: 'admins',
      title: 'Administradores',
      body: 'Si alguien te ayuda, invítalo aquí. Tú sigues siendo el dueño y puedes quitar el acceso cuando quieras.',
      screen: ctx.plan==='pro'?'negocio':'administradores',
      target: ctx.plan==='pro'?'[data-go="proDashboard"]':'[data-tour="team-access"]',
    });
    steps.push({
      id: 'permisos',
      title: 'Permisos con cuidado',
      body: 'Cada permiso abre una parte: agenda, precios, marca o reportes. Otorga solo lo que esa persona necesita.',
      screen: ctx.plan==='pro'?'negocio':'administradores',
      target: ctx.plan==='pro'?'[data-go="proDashboard"]':'[data-tour="team-access"]',
    });
  } else {
    steps.push({
      id: 'equipo-lista',
      title: 'El equipo en la agenda',
      body: 'Cada persona activa puede recibir citas. Si alguien descansa, desactívala para que no le agenden.',
      screen: 'equipo',
      target: '[data-tour="staff-list"]',
    });
  }
  if(ctx.plan==='pro'&&ctx.online)steps.push({
    id:'sucursales',title:'Tus sucursales',body:'Abre Sucursales para gestionar las ubicaciones contratadas y sus ligas de reserva.',
    screen:'negocio',target:'[data-go="proSucursales"]',
  });
  steps.push({
    id: 'stats',
    title: ctx.plan==='pro'&&ctx.online?'Resumen global':'Estadísticas',
    body: ctx.plan==='pro'&&ctx.online?'Compara citas y ocupación de tus sucursales. Los importes son valores reservados, no cobros.':'Aquí ves citas, valor y cómo se mueve la semana. Sirve para decidir horarios y a quién reforzar.',
    screen: ctx.plan==='pro'&&ctx.online?'negocio':'resumen',
    target: ctx.plan==='pro'&&ctx.online?'[data-go="proDashboard"]':'[data-tour="stats"]',
  });
  steps.push({
    id: 'negocio',
    title: 'El resumen del mes',
    body: 'En Mi negocio tienes el pulso del mes. Vuelve cuando quieras, sin prisa.',
    screen: 'negocio',
    target: '[data-tour="month-stats"]',
  });
  steps.push({
    id: 'marca',
    title: 'WhatsApp y datos del negocio',
    body: 'En Configuración también está el WhatsApp del negocio, para que el cliente pueda avisarte después de reservar.',
    screen: 'ajustes',
    target: '[data-tour="hours"]',
  });
  steps.push({
    id: 'servicios',
    title: 'Servicios del equipo',
    body: 'Cada persona atiende los servicios activos. Revisa precios y duraciones para que la agenda no se desfase.',
    screen: 'ajustes',
    target: '[data-tour="services"]',
  });
  return steps;
}

function adminEquipoSteps(ctx) {
  const steps = [];
  if (hasPerm(ctx, 'professionals.manage')) {
    steps.push({
      id: 'staff',
      title: 'El equipo',
      body: 'Si el dueño te lo permitió, aquí ves y ajustas a quienes atienden.',
      screen: 'agenda',
      target: '[data-tour="admin-staff"]',
    });
  }
  if (hasPerm(ctx, 'finance.reports')) {
    steps.push({
      id: 'reportes',
      title: 'Reportes',
      body: 'Los reportes financieros piden permiso especial. Úsalos solo para lo que el dueño te encargó.',
      screen: 'agenda',
      target: '[data-tour="admin-finance"]',
    });
  }
  steps.push({
    id: 'limite',
    title: 'Tú no cambias permisos',
    body: 'Los permisos los mueve el dueño. Si te falta una herramienta, pídesela; no aparece sola.',
    screen: 'agenda',
    target: '[data-tour="admin-home"]',
  });
  while (steps.length < 4) {
    steps.push({
      id: 'extra-' + steps.length,
      title: 'Trabaja con lo autorizado',
      body: 'Tu pantalla solo muestra lo que puedes hacer. Así se evita un cambio por accidente.',
      screen: 'agenda',
      target: '[data-tour="agenda-day"]',
    });
  }
  return steps.slice(0, 5);
}

export function availableTours(rawCtx) {
  const ctx = normalizeContext(rawCtx);
  const ids = ['inicio', 'portada', 'agenda'];
  if (canSeeTeamTour(ctx)) ids.push('equipo');
  return ids.map((id) => ({ ...TOUR_META[id] }));
}

export function stepsForTour(tourId, rawCtx) {
  const ctx = normalizeContext(rawCtx);
  const admin = ctx.surface === 'admin';
  if (tourId === 'inicio') return admin ? adminInicioSteps(ctx) : ownerInicioSteps(ctx);
  if (tourId === 'portada') return admin ? adminPortadaSteps(ctx) : ownerPortadaSteps(ctx);
  if (tourId === 'agenda') return admin ? adminAgendaSteps(ctx) : ownerAgendaSteps(ctx);
  if (tourId === 'equipo') {
    if (!canSeeTeamTour(ctx)) return [];
    return admin ? adminEquipoSteps(ctx) : ownerEquipoSteps(ctx);
  }
  return [];
}

export function storageKey(userId, businessId) {
  return TOUR_STORAGE_PREFIX + String(userId || 'local') + ':' + String(businessId || 'negocio');
}

export function emptyProgress(userId, businessId) {
  return {
    v: TOUR_SCHEMA_VERSION,
    userId: String(userId || 'local'),
    businessId: String(businessId || 'negocio'),
    introSettled: false,
    tours: {
      inicio: { status: 'pending', at: null },
      portada: { status: 'pending', at: null },
      agenda: { status: 'pending', at: null },
      equipo: { status: 'pending', at: null },
    },
  };
}

function cleanStatus(value) {
  return value === 'completed' || value === 'skipped' || value === 'pending' ? value : 'pending';
}

export function sanitizeProgress(raw, userId, businessId) {
  const base = emptyProgress(userId, businessId);
  if (!raw || typeof raw !== 'object') return base;
  const tours = raw.tours && typeof raw.tours === 'object' ? raw.tours : {};
  Object.keys(base.tours).forEach((id) => {
    const row = tours[id];
    if (!row || typeof row !== 'object') return;
    base.tours[id] = {
      status: cleanStatus(row.status),
      at: typeof row.at === 'string' ? row.at : null,
    };
  });
  base.introSettled = raw.introSettled === true
    || base.tours.inicio.status === 'completed'
    || base.tours.inicio.status === 'skipped';
  if (raw.v === TOUR_SCHEMA_VERSION) base.v = TOUR_SCHEMA_VERSION;
  return base;
}

export function readProgress(storage, userId, businessId) {
  const key = storageKey(userId, businessId);
  try {
    const raw = storage && storage.getItem ? storage.getItem(key) : null;
    if (!raw) return emptyProgress(userId, businessId);
    return sanitizeProgress(JSON.parse(raw), userId, businessId);
  } catch (e) {
    return emptyProgress(userId, businessId);
  }
}

export function writeProgress(storage, progress) {
  const clean = sanitizeProgress(progress, progress && progress.userId, progress && progress.businessId);
  const key = storageKey(clean.userId, clean.businessId);
  if (storage && storage.setItem) storage.setItem(key, JSON.stringify(clean));
  return clean;
}

export function markTour(progress, tourId, status, at) {
  const next = sanitizeProgress(progress, progress.userId, progress.businessId);
  if (!next.tours[tourId]) return next;
  const stamp = at || new Date().toISOString();
  if (status === 'completed') {
    next.tours[tourId] = { status: 'completed', at: stamp };
  } else if (status === 'skipped' && next.tours[tourId].status !== 'completed') {
    next.tours[tourId] = { status: 'skipped', at: stamp };
  }
  if (tourId === 'inicio' && (status === 'completed' || status === 'skipped')) next.introSettled = true;
  return next;
}

export function tourIsDone(progress, tourId) {
  return Boolean(progress && progress.tours && progress.tours[tourId] && progress.tours[tourId].status === 'completed');
}

export function progressSummary(progress, rawCtx) {
  const tours = availableTours(rawCtx);
  const total = tours.length;
  const completed = tours.filter((t) => tourIsDone(progress, t.id)).length;
  const percent = total ? Math.round((completed / total) * 100) : 0;
  return {
    completed,
    total,
    percent,
    label: completed + ' de ' + total + ' recorridos completados',
  };
}

export function shouldAutoStartIntro(progress) {
  const clean = sanitizeProgress(progress, progress && progress.userId, progress && progress.businessId);
  return clean.introSettled !== true;
}

export function helpToursHtml(progress, rawCtx) {
  const ctx = normalizeContext(rawCtx);
  const summary = progressSummary(progress, ctx);
  const cards = availableTours(ctx).map((tour) => {
    const done = tourIsDone(progress, tour.id);
    const action = done ? 'Repetir' : 'Iniciar';
    return '<article class="tour-help-card" data-tour-card="' + esc(tour.id) + '">'
      + '<div class="tour-help-top"><span class="tour-help-state' + (done ? ' is-done' : '') + '">'
      + '<span class="tour-step-icon">' + ic(tour.icon || 'sparkle', 16) + '</span>'
      + (done ? ic('check', 16) + ' Completado' : 'Pendiente')
      + '</span><span class="tour-help-time">' + esc(tour.duration) + '</span></div>'
      + '<h3>' + esc(tour.title) + '</h3>'
      + '<p>' + esc(tour.blurb) + '</p>'
      + '<button type="button" class="btn ' + (done ? 'outline' : 'primary') + ' sm" data-tour-start="' + esc(tour.id) + '">'
      + esc(action) + '</button></article>';
  }).join('');
  return '<section class="tour-help" data-tour="help-tours">'
    + '<div class="eyebrow">Ayuda</div>'
    + '<h2 class="h2" style="margin-top:6px">Recorridos guiados</h2>'
    + '<p class="sub">Paseos cortos para conocer tu agenda. Puedes salir cuando quieras.</p>'
    + '<div class="tour-help-progress" data-tour="help-progress">'
    + '<div class="tour-help-progress-label">' + esc(summary.label) + '</div>'
    + '<div class="tour-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + summary.percent + '">'
    + '<i style="width:' + summary.percent + '%"></i></div></div>'
    + '<div class="tour-help-list">' + cards + '</div></section>';
}

function revealTarget(el) {
  if (!el || typeof window === 'undefined') return;
  const cardReserve = Math.min(320, Math.round(window.innerHeight * 0.42));
  const topSafe = 64;
  const rect = el.getBoundingClientRect();
  const maxBottom = window.innerHeight - cardReserve;
  if (rect.top < topSafe) window.scrollBy(0, rect.top - topSafe);
  else if (rect.bottom > maxBottom) window.scrollBy(0, rect.bottom - maxBottom + 12);
}

function canUseDom() {
  return typeof document !== 'undefined'
    && document.body
    && typeof document.createElement === 'function'
    && typeof document.querySelector === 'function';
}

function raf(fn) {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(fn);
  return setTimeout(fn, 0);
}

function padRect(rect, pad) {
  const p = pad == null ? 8 : pad;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  return {
    top: Math.max(8, rect.top - p),
    left: Math.max(8, rect.left - p),
    width: Math.min(vw - 16, rect.width + p * 2),
    height: Math.min(vh - 16, rect.height + p * 2),
  };
}

export function createTourHost(options) {
  const opts = options || {};
  const storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : {
    getItem: () => null,
    setItem: () => {},
  });
  let active = null;
  let root = null;
  let placing = 0;
  let preparing = false;

  function ctx() {
    return normalizeContext(typeof opts.getContext === 'function' ? opts.getContext() : {});
  }

  function progress() {
    const c = ctx();
    return readProgress(storage, c.userId, c.businessId);
  }

  function save(next) {
    return writeProgress(storage, next);
  }

  function ensureRoot() {
    if (!canUseDom()) return null;
    if (root && root.isConnected) return root;
    root = document.createElement('div');
    root.className = 'tour-root';
    root.setAttribute('data-tour-root', '1');
    document.body.appendChild(root);
    root.addEventListener('click', onRootClick);
    return root;
  }

  function destroyRoot() {
    if (!root) return;
    root.removeEventListener('click', onRootClick);
    root.remove();
    root = null;
    if (canUseDom()) document.body.classList.remove('tour-open');
  }

  function onRootClick(e) {
    const t = e.target.closest('button');
    if (!t || !root.contains(t)) return;
    if (t.hasAttribute('data-tour-close') || t.hasAttribute('data-tour-skip')) {
      skipActive();
      return;
    }
    if (t.hasAttribute('data-tour-back')) {
      go(-1);
      return;
    }
    if (t.hasAttribute('data-tour-next')) {
      go(1);
      return;
    }
    if (t.hasAttribute('data-tour-done')) {
      finishActive(true);
      return;
    }
    if (t.hasAttribute('data-tour-repeat')) {
      const id = active && active.tourId;
      finishActive(false);
      if (id) start(id);
    }
  }

  function skipActive() {
    if (!active) return;
    const next = markTour(progress(), active.tourId, 'skipped');
    save(next);
    stop();
    if (typeof opts.onStop === 'function') opts.onStop('skipped');
  }

  function finishActive(closeUi) {
    if (!active) return;
    const id = active.tourId;
    save(markTour(progress(), id, 'completed'));
    if (closeUi) {
      stop();
      if (typeof opts.onStop === 'function') opts.onStop('completed');
    }
  }

  function stop() {
    active = null;
    destroyRoot();
  }

  async function prepareStep(step) {
    try {
      preparing = true;
      if (typeof opts.navigate === 'function') await opts.navigate(step);
      if (step && step.openFirstAppointment && typeof opts.openFirstAppointment === 'function') {
        await opts.openFirstAppointment();
      }
    } finally {
      preparing = false;
    }
  }

  function findTarget(step) {
    if (!step || !step.target || !canUseDom()) return null;
    return document.querySelector(step.target);
  }

  function renderChrome(step, index, total, hole) {
    const host = ensureRoot();
    if (!host) return;
    document.body.classList.add('tour-open');
    const pct = Math.round(((index + 1) / total) * 100);
    const shades = hole
      ? '<div class="tour-shade" style="top:0;left:0;right:0;height:' + hole.top + 'px"></div>'
        + '<div class="tour-shade" style="top:' + hole.top + 'px;left:0;width:' + hole.left + 'px;height:' + hole.height + 'px"></div>'
        + '<div class="tour-shade" style="top:' + hole.top + 'px;left:' + (hole.left + hole.width) + 'px;right:0;height:' + hole.height + 'px"></div>'
        + '<div class="tour-shade" style="top:' + (hole.top + hole.height) + 'px;left:0;right:0;bottom:0"></div>'
        + '<div class="tour-hole" style="top:' + hole.top + 'px;left:' + hole.left + 'px;width:' + hole.width + 'px;height:' + hole.height + 'px"></div>'
      : '<div class="tour-shade" style="inset:0"></div>';
    host.innerHTML = shades
      + '<div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title">'
      + '<div class="tour-card-top">'
      + '<div class="tour-step-id"><span class="tour-step-icon">' + ic(STEP_ICONS[step.id] || 'sparkle', 18) + '</span>'
      + '<div class="tour-count">Paso ' + (index + 1) + ' de ' + total + '</div></div>'
      + '<button type="button" class="tour-x" data-tour-close aria-label="Cerrar recorrido">' + ic('x', 18) + '</button>'
      + '</div>'
      + '<div class="tour-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>'
      + '<div class="tour-rule" aria-hidden="true"></div>'
      + '<h2 id="tour-title">' + esc(step.title) + '</h2>'
      + '<p>' + esc(step.body) + '</p>'
      + '<button type="button" class="tour-skip" data-tour-skip>Omitir</button>'
      + '<div class="tour-nav">'
      + '<button type="button" class="btn outline" data-tour-back' + (index === 0 ? ' disabled' : '') + '>Atrás</button>'
      + '<button type="button" class="btn primary" data-tour-next>' + (index === total - 1 ? 'Terminar' : 'Siguiente') + '</button>'
      + '</div></div>';
  }

  function renderDone() {
    const host = ensureRoot();
    if (!host) return;
    document.body.classList.add('tour-open');
    host.innerHTML = '<div class="tour-shade" style="inset:0"></div>'
      + '<div class="tour-card tour-done" role="dialog" aria-modal="true" aria-labelledby="tour-done-title">'
      + '<div class="tour-card-top">'
      + '<div class="tour-count">Listo</div>'
      + '<button type="button" class="tour-x" data-tour-close aria-label="Cerrar">' + ic('x', 18) + '</button>'
      + '</div>'
      + '<h2 id="tour-done-title">Ya puedes usar Temporu con más calma</h2>'
      + '<p>Recorriste lo esencial. Si algo no quedó claro, lo vuelves a ver cuando quieras.</p>'
      + '<div class="tour-nav">'
      + '<button type="button" class="btn outline" data-tour-repeat>Repetir recorrido</button>'
      + '<button type="button" class="btn primary" data-tour-done>Empezar a usar Temporu</button>'
      + '</div>'
      + '<p class="tour-help-note">Siempre puedes volver a tomar este recorrido en la sección Ayuda.</p>'
      + '</div>';
  }

  async function place(skipPrepare = false) {
    if (!active || active.done) return;
    const token = ++placing;
    const step = active.steps[active.index];
    if (!skipPrepare) await prepareStep(step);
    if (!active || token !== placing) return;
    await new Promise((r) => raf(() => raf(r)));
    if (!active || token !== placing) return;
    const el = findTarget(step);
    revealTarget(el);
    await new Promise((r) => setTimeout(r, 180));
    if (!active || token !== placing) return;
    let rect = el ? el.getBoundingClientRect() : null;
    let hole = rect && rect.width > 0 && rect.height > 0 ? padRect(rect) : null;
    renderChrome(step, active.index, active.steps.length, hole);
    const card = root && root.querySelector('.tour-card');
    if (el && card && hole) {
      const cardTop = card.getBoundingClientRect().top;
      if (hole.top + hole.height > cardTop - 10) {
        window.scrollBy(0, hole.top + hole.height - cardTop + 18);
        await new Promise((r) => setTimeout(r, 80));
        if (!active || token !== placing) return;
        rect = el.getBoundingClientRect();
        hole = rect.width > 0 && rect.height > 0 ? padRect(rect) : null;
        renderChrome(step, active.index, active.steps.length, hole);
      }
    }
  }

  async function go(delta) {
    if (!active || active.done) return;
    const next = active.index + delta;
    if (next < 0) return;
    if (next >= active.steps.length) {
      active.done = true;
      save(markTour(progress(), active.tourId, 'completed'));
      renderDone();
      return;
    }
    active.index = next;
    await place();
  }

  async function start(tourId) {
    if (!canUseDom()) return false;
    const steps = stepsForTour(tourId, ctx());
    if (!steps.length) return false;
    active = { tourId, steps, index: 0, done: false };
    await place();
    return true;
  }

  async function maybeAutoStart() {
    if (active) return false;
    if (!shouldAutoStartIntro(progress())) return false;
    return start('inicio');
  }

  function refresh() {
    if (preparing) return;
    if (!active || !canUseDom()) return;
    if (active.done) {
      renderDone();
      return;
    }
    place(true);
  }

  function handleHelpClick(e) {
    const node = e && e.target && typeof e.target.closest === 'function'
      ? e.target.closest('[data-tour-start]')
      : null;
    if (!node) return false;
    const id = typeof node.getAttribute === 'function'
      ? node.getAttribute('data-tour-start')
      : (node.dataset && node.dataset.tourStart);
    if (!id) return false;
    start(id);
    return true;
  }

  return {
    start,
    stop,
    refresh,
    maybeAutoStart,
    handleHelpClick,
    progress,
    isActive: () => Boolean(active),
    helpHtml: () => helpToursHtml(progress(), ctx()),
  };
}
