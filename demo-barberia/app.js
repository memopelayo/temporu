/* Demo interactivo · agenda en línea para negocios (datos de ejemplo) */
(function () {
'use strict';

// ---------- Fechas relativas ----------
function isoOf(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
var TODAY = isoOf(new Date());
var SUN_TODAY = new Date().getDay() === 0;
// "Ahora" del demo: 2:40 p.m. entre semana; en domingo 11:40 a.m. para que el día se vea lleno.
var NOW = SUN_TODAY ? 11 * 60 + 40 : 14 * 60 + 40;
var DOW = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
var DOWL = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
var MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
var MONS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
var DEMO_URL = window.DEMO_URL || 'temporu.com/demo-barberia/';
var BASE = window.DEMO_BASE || '';

// ---------- Marcas de ejemplo ----------
function S(id, name, dur, price, icon, note) { return { id: id, name: name, dur: dur, price: price, icon: icon, note: note || '' }; }
var BRANDS = {
  donchucho: {
    id: 'donchucho', label: 'Barbería Don Chucho', kind: 'Barbería clásica', full: 'Barbería Don Chucho', mini: 'Barbería <b>Don Chucho</b>',
    kicker: 'Barbería', h1: 'Don <em>Chucho</em>', tag: 'Cortes con oficio desde 2012', logo: 'scissors', folio: 'DC',
    address: 'Av. 25 Poniente 512, Col. Santa María, Puebla', short: 'Av. 25 Poniente 512', hero: 'assets/local.jpg', heroPos: 'center 60%',
    owner: 'Don Chucho', staffWord: 'Barbero', staffPl: 'Barberos', notesTitle: 'Notas del barbero', fem: false,
    visitWord: 'corte', dueTitle: 'Ya les toca corte', dueOne: 'Ya le toca corte', thanks: 'Gracias por el corte de la otra vez, quedé muy contento.',
    demoClient: ['Diego Ramírez', '222 418 7735'],
    theme: { ink: '#1B2A4A', ink2: '#24365C', inkd: '#14203A', cream: '#FAFAF9', line: '#E3E5EA', muted: '#5B6475', muted2: '#98A0AE', soft: '#E9EDF5', soft2: '#F1F2F5', accLine: '#C5CEDF', acc: '#C8102E', onAcc: '#FFFFFF', accSoft: '#FBE9EC', onInk2: '#C9D3E6', em: '#1B2A4A', text2: '#3E4759', accText: '#C8102E',
      deco: 'repeating-linear-gradient(115deg,#1B2A4A 0 5px,#FFFFFF 5px 8px,#C8102E 8px 13px,#FFFFFF 13px 16px)' },
    staff: [['ch', 'Don Chucho', 'Chucho', 'Dueño', 'Ch'], ['lm', 'Luis', 'Luis', 'Barbero', 'LM'], ['mt', 'Marco', 'Marco', 'Barbero', 'MT']],
    staffCol: ['#1B2A4A', '#3A4A6B', '#6B7690'],
    services: [S('clasico', 'Corte clásico', 45, 180, 'scissors'), S('cortebarba', 'Corte y barba', 70, 280, 'sparkle'), S('barba', 'Arreglo de barba', 30, 130, 'drop', 'toalla caliente'),
      S('nino', 'Corte de niño', 35, 150, 'smiley', 'hasta 12 años'), S('navaja', 'Afeitado con navaja', 40, 160, 'hand-soap'), S('rapado', 'Rapado a máquina', 25, 120, 'wind')],
    clients: [
      ['Jorge Méndez', ['Degradado bajo, número 2 en los lados', 'Arriba con tijera, sin máquina', 'Barba delineada, nada de navaja en el cuello']],
      ['Andrés Luna', ['Clásico con raya de lado', 'Patillas rectas']],
      ['Saúl Jiménez', ['Es el papá de Saúlito (8 años)', 'Al niño le gusta ver caricaturas mientras lo cortan']],
      ['Iván Ortega', ['Degradado medio', 'Diseño de línea del lado izquierdo']],
      ['Emiliano Cruz', ['Barba cuadrada', 'Usa aceite de barba']],
      ['Pablo Herrera', ['Barba larga, solo recorte']],
      ['Tomás Aguilar', ['Corte clásico, tijera arriba', 'Cliente desde que abrió la barbería']],
      ['Raúl Castillo', ['Rapado número 1']],
      ['Marco Antonio Ruiz', ['Corte y barba', 'Barba con toalla caliente']],
      ['Rodrigo Peña', ['Afeitado con navaja, piel sensible']],
      ['Ricardo Salas', ['Clásico, raya del lado derecho']],
      ['Fernando Ríos', ['Corte y barba, barba corta']],
      ['Alejandro Vega', ['Degradado alto', 'Prefiere a Marco']],
      ['Héctor Navarro', ['Afeitado con navaja y toalla caliente']],
      ['Daniel Ponce', ['Rapado número 2']]
    ]
  },
  navaja: {
    id: 'navaja', label: 'Navaja Negra', kind: 'Barbería moderna', full: 'Barbería Navaja Negra', mini: 'Navaja <b>Negra</b>',
    kicker: 'Barbería', h1: 'Navaja <em>Negra</em>', tag: 'Degradados, barba y buen ambiente', logo: 'scissors', folio: 'NN',
    address: 'Calle 3 Sur 1508, Col. El Carmen, Puebla', short: 'Calle 3 Sur 1508', hero: 'assets/hero-navaja.jpg', heroPos: 'center 55%',
    owner: 'Beto', staffWord: 'Barbero', staffPl: 'Barberos', notesTitle: 'Notas del barbero', fem: false,
    visitWord: 'corte', dueTitle: 'Ya les toca corte', dueOne: 'Ya le toca corte', thanks: 'Quedó bien chido el degradado, gracias.',
    demoClient: ['Diego Ramírez', '222 418 7735'],
    theme: { ink: '#161616', ink2: '#2A2A2A', inkd: '#000000', cream: '#FAFAF8', line: '#E6E4DF', muted: '#5E5B55', muted2: '#A19D95', soft: '#F3EEE4', soft2: '#F2F1EE', accLine: '#DCCDAE', acc: '#C9A45C', onAcc: '#161616', accSoft: '#F7F0E1', onInk2: '#D9C9A6', em: '#A9843F', text2: '#45423D', accText: '#8E6D2F',
      deco: 'linear-gradient(90deg,#C9A45C,#E9D3A0)' },
    staff: [['ch', 'Beto Lozano', 'Beto', 'Dueño', 'BL'], ['lm', 'Iker', 'Iker', 'Barbero', 'IK'], ['mt', 'Sam', 'Sam', 'Barbero', 'SA']],
    staffCol: ['#161616', '#3B3A37', '#8C7A55'],
    services: [S('clasico', 'Degradado', 45, 220, 'scissors'), S('cortebarba', 'Corte y barba', 70, 340, 'sparkle'), S('barba', 'Perfilado de barba', 30, 160, 'drop', 'toalla caliente'),
      S('nino', 'Corte junior', 35, 180, 'smiley', 'hasta 12 años'), S('navaja', 'Afeitado con navaja', 40, 200, 'hand-soap'), S('rapado', 'Diseño de líneas', 25, 90, 'paint-brush')],
    clients: [
      ['Axel Torres', ['Degradado bajo, número 1 en los lados', 'Arriba texturizado']],
      ['Mateo Guzmán', ['Raya marcada con navaja']],
      ['Leonardo Ávila', ['Trae a su hijo Leo (9 años)', 'Al niño, corte junior con degradado']],
      ['Diego Cortés', ['Degradado medio', 'Dos líneas del lado izquierdo']],
      ['Sebastián Mora', ['Barba de candado', 'Usa bálsamo']],
      ['Óscar Lira', ['Barba larga, solo perfilado']],
      ['Bruno Sandoval', ['Degradado clásico', 'Cliente desde la apertura']],
      ['Ángel Ruiz', ['Rapado número 0.5']],
      ['Eduardo Paz', ['Corte y barba', 'Barba con toalla caliente']],
      ['Gael Reyes', ['Afeitado con navaja, piel sensible']],
      ['Santiago Lara', ['Degradado alto con copete']],
      ['Emilio Fuentes', ['Corte y barba, barba corta']],
      ['Joel Medina', ['Degradado bajo', 'Prefiere a Sam']],
      ['Adrián Rangel', ['Afeitado con navaja']],
      ['Rubén Vela', ['Rapado y diseño de líneas']]
    ]
  },
  alba: {
    id: 'alba', label: 'Casa Alba', kind: 'Salón de belleza', full: 'Casa Alba Salón', mini: 'Casa <b>Alba</b>',
    kicker: 'Salón de belleza', h1: 'Casa <em>Alba</em>', tag: 'Color, corte y peinado sin prisas', logo: 'flower-lotus', folio: 'CA',
    address: 'Calle 11 Sur 3704, Col. Gabriel Pastor, Puebla', short: 'Calle 11 Sur 3704', hero: 'assets/hero-alba.jpg', heroPos: 'center 55%',
    owner: 'Alba', staffWord: 'Estilista', staffPl: 'Estilistas', notesTitle: 'Notas de la estilista', fem: true,
    visitWord: 'visita', dueTitle: 'Ya les toca cita', dueOne: 'Ya le toca cita', thanks: 'Me encantó cómo quedó el color, ¡gracias!',
    demoClient: ['Lorena Ramírez', '222 418 7735'],
    theme: { ink: '#4A2E31', ink2: '#5E3D40', inkd: '#3A2326', cream: '#FCF8F6', line: '#EEE2DE', muted: '#7A6266', muted2: '#B39FA2', soft: '#F6E8E4', soft2: '#F6F0ED', accLine: '#E6CBC5', acc: '#A95A63', onAcc: '#FFFFFF', accSoft: '#F7E6E6', onInk2: '#E9D2CF', em: '#A95A63', text2: '#5C4447', accText: '#A95A63',
      deco: 'linear-gradient(90deg,#E8C3BC,#A95A63)' },
    staff: [['ch', 'Alba Montiel', 'Alba', 'Dueña', 'AM'], ['lm', 'Fer', 'Fer', 'Estilista', 'FE'], ['mt', 'Caro', 'Caro', 'Estilista', 'CA']],
    staffCol: ['#4A2E31', '#7A4F53', '#B08A86'],
    services: [S('clasico', 'Corte de dama', 45, 350, 'scissors', 'incluye secado'), S('cortebarba', 'Tinte de raíz', 90, 750, 'paint-brush', 'incluye secado'), S('barba', 'Peinado u ondas', 45, 400, 'sparkle', 'eventos y fiestas'),
      S('nino', 'Keratina', 120, 1400, 'drop', 'precio según largo'), S('navaja', 'Tratamiento hidratante', 45, 450, 'flower-lotus'), S('rapado', 'Maquillaje social', 60, 850, 'paint-brush'),
      S('mechas', 'Mechas o balayage', 180, 2200, 'sparkle', 'desde, según largo'), S('base', 'Base (permanente)', 120, 950, 'hair-dryer', 'ondulado natural')],
    clients: [
      ['Mariana López', ['Capas largas, solo puntas', 'Secado con ondas suaves']],
      ['Fernanda Ruiz', ['Fleco de cortina', 'Le gusta lacio']],
      ['Paola Garza', ['Keratina cada 3 meses', 'Cabello largo y grueso']],
      ['Daniela Ortiz', ['Bob a la mandíbula']],
      ['Sofía Cruz', ['Tinte castaño 6.3 en raíz', 'Cuero cabelludo sensible']],
      ['Regina Herrera', ['Peinados para eventos, recogido bajo']],
      ['Lucía Aguilar', ['Corte en capas', 'Clienta desde la apertura']],
      ['Andrea Castillo', ['Maquillaje natural para eventos']],
      ['Valeria Peña', ['Tinte de raíz y matiz', 'Prefiere a Alba']],
      ['Camila Navarro', ['Tratamiento hidratante cada mes', 'Puntas resecas']],
      ['Ximena Ríos', ['Capas largas y secado']],
      ['Renata Vega', ['Tinte de raíz, rubio cenizo']],
      ['Natalia Salas', ['Corte recto', 'Prefiere a Caro']],
      ['Gabriela Ponce', ['Mechas tipo balayage, rubio miel']],
      ['Jimena Lara', ['Base cada 4 meses', 'Ondas suaves']]
    ]
  },
  lila: {
    id: 'lila', label: 'Estudio Lila', kind: 'Estudio de uñas', full: 'Estudio Lila', mini: 'Estudio <b>Lila</b>',
    kicker: 'Estudio de uñas', h1: 'Estudio <em>Lila</em>', tag: 'Uñas bonitas, con calma y buen café', logo: 'hand-heart', folio: 'EL',
    address: 'Av. Juárez 2915, Col. La Paz, Puebla', short: 'Av. Juárez 2915', hero: 'assets/hero-lila.jpg', heroPos: 'center 50%',
    owner: 'Dani', staffWord: 'Manicurista', staffPl: 'Manicuristas', notesTitle: 'Notas de la manicurista', fem: true,
    visitWord: 'visita', dueTitle: 'Ya les toca retoque', dueOne: 'Ya le toca retoque', thanks: '¡Me encantaron mis uñas! Gracias.',
    demoClient: ['Lorena Ramírez', '222 418 7735'],
    theme: { ink: '#3B2F63', ink2: '#4C3F78', inkd: '#2C2350', cream: '#FBFAFD', line: '#E7E3F0', muted: '#6A6380', muted2: '#A7A1B8', soft: '#EFEAF8', soft2: '#F3F1F7', accLine: '#D3C8EA', acc: '#8A63C9', onAcc: '#FFFFFF', accSoft: '#F1EAFB', onInk2: '#D7CDEE', em: '#8A63C9', text2: '#4A4560', accText: '#7D56BD',
      deco: 'linear-gradient(90deg,#CDB9F0,#8A63C9)' },
    staff: [['ch', 'Dani Robles', 'Dani', 'Dueña', 'DR'], ['lm', 'Vale', 'Vale', 'Manicurista', 'VA'], ['mt', 'Xime', 'Xime', 'Manicurista', 'XI']],
    staffCol: ['#3B2F63', '#6650A0', '#9C8BC4'],
    services: [S('clasico', 'Gelish en manos', 60, 280, 'paint-brush'), S('cortebarba', 'Uñas acrílicas', 90, 480, 'sparkle', 'largo natural'), S('barba', 'Retiro de gelish o acrílico', 30, 120, 'drop'),
      S('nino', 'Baño de acrílico', 75, 420, 'hand-heart', 'sobre uña natural'), S('navaja', 'Pedicure spa', 60, 380, 'flower-lotus'), S('rapado', 'Diseño *nail art*', 20, 60, 'paint-brush', 'por dos uñas'),
      S('pedigel', 'Pedicure con gelish', 75, 450, 'flower-lotus'), S('retoque', 'Retoque de acrílicas', 60, 350, 'sparkle', 'cada 2 a 3 semanas')],
    clients: [
      ['Ana Paula Méndez', ['Almendra corta, tonos nude']],
      ['Karla Luna', ['Francés clásico']],
      ['Brenda Jiménez', ['Baño de acrílico, forma almendra', 'Tonos pastel']],
      ['Itzel Ortega', ['Cuadrada corta, rojo cereza']],
      ['Monserrat Cruz', ['Acrílico largo natural', 'Le gustan los brillos']],
      ['Alejandra Herrera', ['Retiro y esmaltado']],
      ['Diana Aguilar', ['Clienta desde la apertura', 'Siempre pide café']],
      ['Elena Castillo', ['Gelish con diseño minimalista']],
      ['Mariana Ruiz', ['Acrílico con francés', 'Prefiere a Dani']],
      ['Liliana Peña', ['Pedicura spa, piel sensible']],
      ['Abril Sánchez', ['Esmaltado semipermanente, lila']],
      ['Paulina Vega', ['Acrílico almendra']],
      ['Carolina Ríos', ['Esmaltado nude', 'Prefiere a Xime']],
      ['Melissa Ponce', ['Pedicura spa cada mes']],
      ['Tania Lara', ['Diseño de flores en dos uñas', 'Gelish nude']]
    ]
  }
};
var BRAND_ORDER = ['donchucho', 'navaja', 'alba', 'lila'];
var BRAND_ALIAS = { donchucho: 'donchucho', barberia: 'donchucho', navaja: 'navaja', moderna: 'navaja', alba: 'alba', salon: 'alba', lila: 'lila', unas: 'lila', 'uñas': 'lila' };
function brandParam(v) { return v ? BRAND_ALIAS[String(v).toLowerCase()] || null : null; }
var QS_BRAND = (function () { try { return brandParam(new URLSearchParams(location.search).get('marca')); } catch (e) { return null; } })();
// Marca fija del punto de entrada (index.html) y marcas que se pueden elegir con el selector
var ENTRY = brandParam(window.DEMO_BRAND) || QS_BRAND || 'donchucho';
var SWITCH = Array.isArray(window.DEMO_SWITCH) ? window.DEMO_SWITCH.filter(function (x) { return BRANDS[x]; }) : (window.DEMO_BRAND ? [] : BRAND_ORDER);
if (QS_BRAND && SWITCH.indexOf(QS_BRAND) < 0 && QS_BRAND !== ENTRY) SWITCH = SWITCH.length ? SWITCH.concat([QS_BRAND]) : [];
function canSwitch() { return SWITCH.length > 1; }

// Clientes: los mismos patrones de visita para todas las marcas (los nombres cambian por marca).
// [id, cada cuántas semanas, visitas, desde, historial [días atrás, servicio, quién]]
var CLIENT_BASE = [
  ['jorge', 3, 18, '2023', [[21, 'clasico', 'ch'], [42, 'cortebarba', 'ch'], [63, 'clasico', 'lm'], [84, 'clasico', 'ch'], [105, 'cortebarba', 'ch'], [126, 'clasico', 'mt']]],
  ['andres', 4, 11, '2024', [[27, 'clasico', 'lm'], [55, 'clasico', 'ch'], [83, 'cortebarba', 'lm'], [111, 'clasico', 'lm']]],
  ['saul', 3, 26, '2022', [[20, 'nino', 'mt'], [41, 'nino', 'mt'], [62, 'nino', 'lm'], [83, 'nino', 'mt']]],
  ['ivan', 3, 9, '2025', [[19, 'clasico', 'lm'], [40, 'clasico', 'lm'], [61, 'clasico', 'mt']]],
  ['emiliano', 4, 14, '2024', [[28, 'cortebarba', 'ch'], [56, 'barba', 'lm'], [82, 'cortebarba', 'ch']]],
  ['pablo', 5, 6, '2025', [[35, 'barba', 'mt'], [70, 'barba', 'mt']]],
  ['tomas', 3, 31, '2021', [[21, 'clasico', 'ch'], [42, 'barba', 'ch'], [63, 'clasico', 'ch'], [84, 'clasico', 'lm']]],
  ['raul', 2, 8, '2025', [[14, 'rapado', 'lm'], [28, 'rapado', 'mt']]],
  ['marcoa', 4, 15, '2023', [[27, 'cortebarba', 'ch'], [55, 'cortebarba', 'ch'], [83, 'cortebarba', 'mt']]],
  ['rodrigo', 4, 10, '2024', [[28, 'navaja', 'mt'], [56, 'navaja', 'mt']]],
  ['x1', 3, 12, '2023', [[36, 'clasico', 'ch'], [57, 'clasico', 'ch'], [78, 'cortebarba', 'lm']]],
  ['x2', 4, 7, '2024', [[44, 'cortebarba', 'lm'], [72, 'cortebarba', 'lm']]],
  ['x3', 3, 16, '2022', [[29, 'clasico', 'mt'], [50, 'clasico', 'mt'], [71, 'barba', 'mt']]],
  ['x4', 5, 5, '2025', [[63, 'navaja', 'ch'], [98, 'navaja', 'ch']]],
  ['x5', 2, 9, '2025', [[24, 'rapado', 'lm'], [38, 'rapado', 'lm']]]
];
var PHONES = ['222 307 5518', '222 514 2093', '222 690 4417', '222 145 8830', '222 803 1265', '222 377 9054', '222 228 6701', '222 461 3382', '222 735 0146', '222 590 7728', '222 612 4470', '222 958 2316', '222 241 6093', '222 874 5521', '222 336 1987'];

// ---------- Utilidades ----------
function dt(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function iso(d) { return isoOf(d); }
function addDays(s, n) { var d = dt(s); d.setDate(d.getDate() + n); return iso(d); }
function dayList() { var r = []; for (var i = 0; i < 7; i++) r.push(addDays(TODAY, i)); return r; }
function longDate(s) { var d = dt(s); return DOWL[d.getDay()] + ' ' + d.getDate() + ' de ' + MON[d.getMonth()]; }
function shortDate(s) { var d = dt(s); return DOWL[d.getDay()] + ' ' + d.getDate(); }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function mins(t) { var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); }
function hhmm(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function t12(t) { var m = mins(t), h = Math.floor(m / 60), mm = m % 60; var h12 = h % 12; if (h12 === 0) h12 = 12; return h12 + ':' + String(mm).padStart(2, '0'); }
function per(t) { return mins(t) >= 720 ? 'p.m.' : 'a.m.'; }
function t12p(t) { return t12(t) + ' ' + per(t); }
function rangeTxt(a, b) { return per(a) === per(b) ? t12(a) + ' a ' + t12p(b) : t12p(a) + ' a ' + t12p(b); }
function aLas(t) { return (t12(t).split(':')[0] === '1' ? 'a la ' : 'a las ') + t12p(t); }
function nowTxt() { return t12p(hhmm(NOW)); }
function durTxt(d) { if (d < 60) return d + ' min'; var h = Math.floor(d / 60), m = d % 60; return h + ' h' + (m ? ' ' + m + ' min' : ''); }
function money(n) { return '$' + Math.round(n).toLocaleString('es-MX'); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
function initials(n) { return String(n || '').trim().split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase() || '·'; }
function digits(s) { return String(s || '').replace(/\D/g, ''); }

// ---------- Marca activa ----------
var B, BARBERS, CLIENTS, SERVICES;
var REAL_BARBERS = ['ch', 'lm', 'mt'];
function buildClients(br) {
  return CLIENT_BASE.map(function (c, i) {
    var n = br.clients[i];
    return { id: c[0], name: n[0], ini: initials(n[0]), phone: PHONES[i], freq: c[1], visits: c[2], since: c[3], hist: c[4], notes: n[1] };
  });
}
function loadBrand(id) {
  B = BRANDS[id] || BRANDS.donchucho;
  BARBERS = [{ id: 'any', name: 'Sin preferencia', short: 'Sin preferencia', role: B.fem ? 'La primera libre' : 'El primero libre' }].concat(B.staff.map(function (s, i) {
    return { id: s[0], name: s[1], short: s[2], role: s[3], ini: s[4], bg: B.staffCol[i], fg: '#FFFFFF', col: B.staffCol[i] };
  }));
  CLIENTS = buildClients(B);
}
function applyTheme() {
  var t = B.theme, r = document.documentElement.style;
  var map = { '--ink': t.ink, '--ink2': t.ink2, '--terra': t.ink, '--terra-d': t.inkd, '--cream': t.cream, '--line': t.line, '--muted': t.muted, '--muted2': t.muted2,
    '--accent-soft': t.soft, '--soft2': t.soft2, '--accent-line': t.accLine, '--red': t.acc, '--on-red': t.onAcc, '--red-soft': t.accSoft, '--on-ink2': t.onInk2, '--em': t.em, '--text2': t.text2, '--acc-text': t.accText, '--deco': t.deco,
    '--hero': 'url("' + BASE + B.hero + '")', '--hero-pos': B.heroPos };
  for (var k in map) r.setProperty(k, map[k]);
  document.body.dataset.brand = B.id;
  document.title = B.full + ' · Demo';
  var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t.cream);
  var at = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (at) at.setAttribute('content', B.label);
  var dn = document.querySelector('.dn-t'); if (dn) dn.innerHTML = B.h1.replace('<em>', '<i>').replace('</em>', '</i>');
  var ob = document.querySelector('.seg-b[data-mode="dueno"]'); if (ob && ob.firstChild && ob.firstChild.nodeType === 3) ob.firstChild.nodeValue = B.fem ? 'Vista de la dueña' : 'Vista del dueño';
  var ob2 = document.querySelector('.seg-b[data-mode="cliente"]'); if (ob2) ob2.textContent = B.fem ? 'Vista de la clienta' : 'Vista del cliente';
  var ds = document.querySelector('meta[name="description"]'); if (ds) ds.setAttribute('content', 'Demo del sistema de citas en línea de ' + B.full + '. Datos de ejemplo.');
}
function ownerSee() { return B.fem ? 'Ver cómo lo ve la dueña' : 'Ver cómo lo ve el dueño'; }
function staffName(id) { return barber(id).name; }

// ---------- Estado ----------
var KEY_BASE = 'agenda-demo-v3:';
var LAST_KEY = KEY_BASE + 'ultima:' + ENTRY;
function keyFor(id) { return KEY_BASE + id; }
function seedAppts(blocks, services) {
  var a = [], n = 0;
  function sv(id) { for (var i = 0; i < services.length; i++) if (services[i].id === id) return services[i]; return services[0]; }
  function cname(id) { for (var i = 0; i < CLIENTS.length; i++) if (CLIENTS[i].id === id) return CLIENTS[i]; return CLIENTS[0]; }
  function add(date, time, bb, cid, service, extra) {
    var s = sv(service), c = cname(cid);
    var o = { id: 's' + (++n), date: date, time: time, barber: bb, client: c.name, phone: c.phone, service: service, price: s.price, dur: s.dur, seed: true };
    if (extra) for (var k in extra) o[k] = extra[k];
    if (blockHit(blocks, date, bb, mins(time), mins(time) + s.dur)) return;
    a.push(o);
  }
  var isSun = function (d) { return dt(d).getDay() === 0; };
  var D0 = [['10:00', 'ch', 'andres', 'clasico'], ['10:00', 'lm', 'raul', 'rapado'], ['10:45', 'mt', 'jorge', 'clasico'], ['11:30', 'ch', 'marcoa', 'cortebarba'], ['12:15', 'lm', 'ivan', 'clasico'],
    ['13:00', 'mt', 'saul', 'nino'], ['13:00', 'ch', 'tomas', 'barba'], ['14:30', 'mt', 'rodrigo', 'navaja'], ['16:00', 'ch', 'emiliano', 'cortebarba'], ['16:45', 'lm', 'saul', 'nino'],
    ['17:30', 'mt', 'pablo', 'barba'], ['18:15', 'ch', 'tomas', 'clasico'], ['18:15', 'lm', 'ivan', 'clasico']];
  var D1 = [['10:00', 'lm', 'andres', 'clasico', { rem: true }], ['10:45', 'mt', 'saul', 'nino', { rem: true, confirmed: true }], ['11:30', 'ch', 'marcoa', 'cortebarba'], ['13:00', 'mt', 'jorge', 'clasico'],
    ['14:30', 'lm', 'ivan', 'clasico', { rem: true }], ['16:00', 'lm', 'emiliano', 'barba'], ['17:30', 'mt', 'pablo', 'barba', { rem: true, confirmed: true }], ['18:15', 'mt', 'raul', 'rapado'], ['19:00', 'ch', 'rodrigo', 'clasico']];
  var DX = [
    [['10:00', 'ch', 'andres', 'clasico'], ['11:30', 'lm', 'pablo', 'cortebarba'], ['17:30', 'mt', 'ivan', 'clasico'], ['18:15', 'ch', 'emiliano', 'cortebarba']],
    [['10:00', 'lm', 'saul', 'nino'], ['10:45', 'ch', 'jorge', 'cortebarba'], ['12:15', 'mt', 'raul', 'clasico'], ['13:00', 'lm', 'tomas', 'clasico'], ['16:00', 'ch', 'andres', 'cortebarba'], ['17:30', 'mt', 'marcoa', 'barba']]
  ];
  var SUN = [['10:00', 'lm', 'andres', 'clasico'], ['10:45', 'ch', 'ivan', 'clasico'], ['11:30', 'mt', 'saul', 'nino'], ['12:15', 'lm', 'pablo', 'barba'], ['13:00', 'ch', 'jorge', 'cortebarba'], ['13:00', 'mt', 'raul', 'clasico']];
  var SUN1 = [['10:00', 'lm', 'andres', 'clasico', { rem: true }], ['10:45', 'ch', 'marcoa', 'cortebarba'], ['10:45', 'mt', 'saul', 'nino', { rem: true, confirmed: true }], ['11:30', 'ch', 'jorge', 'clasico'],
    ['12:15', 'lm', 'ivan', 'clasico', { rem: true }], ['12:15', 'mt', 'pablo', 'barba', { rem: true, confirmed: true }], ['13:00', 'ch', 'emiliano', 'barba'], ['13:00', 'lm', 'raul', 'rapado']];
  for (var i = 0; i < 7; i++) {
    var d = addDays(TODAY, i), tpl;
    if (isSun(d)) tpl = i === 1 ? SUN1 : SUN;
    else if (i === 0) tpl = D0;
    else if (i === 1) tpl = D1;
    else tpl = DX[i % 2];
    tpl.forEach(function (r) { add(d, r[0], r[1], r[2], r[3], r[4]); });
  }
  return a;
}
function seedBlocks() {
  var off = addDays(TODAY, 3); if (dt(off).getDay() === 0) off = addDays(TODAY, 4);
  var t1 = addDays(TODAY, 1);
  return [
    { id: 'k1', who: 'ch', kind: 'comida', from: '14:00', to: '15:00' },
    { id: 'k2', who: 'mt', kind: 'dia', date: off },
    { id: 'k3', who: 'lm', kind: 'horas', date: t1, from: '12:00', to: '13:30' }
  ];
}
function fresh(brandId) {
  loadBrand(brandId || 'donchucho');
  var services = B.services.map(function (s) { return JSON.parse(JSON.stringify(s)); });
  var blocks = seedBlocks();
  return { v: 3, day: TODAY, brand: B.id, services: services, removed: [], hours: { wk: { o: '10:00', c: '20:00' }, sun: { o: '10:00', c: '15:00', off: false } },
    blocks: blocks, appts: seedAppts(blocks, services), bookings: [], extraClients: [], events: [], unseen: 0, sentRet: {},
    draft: { service: 'cortebarba', barber: 'ch', date: addDays(TODAY, 1), time: '17:30', name: B.demoClient[0], phone: B.demoClient[1], notes: '' },
    resched: null, lastBooking: null, lastAction: null };
}
function loadSaved(id) {
  try { var s = localStorage.getItem(keyFor(id)); if (s) { var o = JSON.parse(s); if (o && o.v === 3 && o.appts && o.day === TODAY && o.brand === id) { loadBrand(id); return o; } } } catch (e) {}
  return null;
}
function load() {
  try { localStorage.removeItem('donchucho-demo-v1'); localStorage.removeItem('donchucho-demo-v2'); localStorage.removeItem('agenda-demo-v3'); } catch (e) {}
  var last = null; try { last = localStorage.getItem(LAST_KEY); } catch (e) {}
  var id = QS_BRAND || (last && (SWITCH.indexOf(last) >= 0) ? last : ENTRY);
  return loadSaved(id) || fresh(id);
}
var store = load();
SERVICES = store.services;
function save() { try { localStorage.setItem(keyFor(store.brand), JSON.stringify(store)); localStorage.setItem(LAST_KEY, store.brand); } catch (e) {} }

function svc(id) {
  var L = [store.services, store.removed, B.services];
  for (var j = 0; j < L.length; j++) for (var i = 0; i < L[j].length; i++) if (L[j][i].id === id) return L[j][i];
  return store.services[0] || B.services[0];
}
function barber(id) { for (var i = 0; i < BARBERS.length; i++) if (BARBERS[i].id === id) return BARBERS[i]; return BARBERS[1]; }
function allAppts() { return store.appts.concat(store.bookings); }
function findAppt(id) { return allAppts().filter(function (a) { return a.id === id; })[0] || null; }
function live(a) { return a.status !== 'cancelada'; }
function apptsOn(date, b) { return allAppts().filter(function (a) { return a.date === date && (!b || b === 'all' || a.barber === b); }); }
function allClients() { return CLIENTS.concat(store.extraClients); }
function clientByName(n) { var L = allClients(); for (var i = 0; i < L.length; i++) if (L[i].name === n) return L[i]; return null; }
function clientById(id) { var L = allClients(); for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }

// ---------- Horario, bloqueos y disponibilidad ----------
function hoursFor(date) {
  var sun = dt(date).getDay() === 0, h = sun ? store.hours.sun : store.hours.wk;
  return { open: mins(h.o), close: mins(h.c), off: !!(sun && h.off) };
}
function slotsFor(date) {
  var h = hoursFor(date), r = [];
  if (h.off) return r;
  for (var m = h.open; m + 25 <= h.close; m += 45) r.push(hhmm(m));
  return r;
}
function blockApplies(k, date) { return k.kind === 'comida' || k.date === date; }
function blockHit(blocks, date, b, start, end) {
  for (var i = 0; i < blocks.length; i++) {
    var k = blocks[i];
    if (k.who !== 'all' && k.who !== b) continue;
    if (!blockApplies(k, date)) continue;
    if (k.kind === 'dia') return k;
    if (start < mins(k.to) && mins(k.from) < end) return k;
  }
  return null;
}
function dayOff(date, b) { return store.blocks.filter(function (k) { return k.kind === 'dia' && k.date === date && (k.who === 'all' || k.who === b); })[0] || null; }
function businessClosed(date) { return hoursFor(date).off || !!store.blocks.filter(function (k) { return k.kind === 'dia' && k.date === date && k.who === 'all'; })[0]; }
// ¿Está libre b para empezar a las t y durar dur?
function isFree(date, b, t, dur, opt) {
  opt = opt || {};
  var h = hoursFor(date); if (h.off) return false;
  var start = mins(t), end = start + dur;
  if (start < h.open || end > h.close + 15) return false;
  if (date === TODAY && (opt.allowNow ? start < NOW : start <= NOW)) return false;
  if (blockHit(store.blocks, date, b, start, end)) return false;
  var list = apptsOn(date, b);
  for (var i = 0; i < list.length; i++) {
    var a = list[i];
    if (!live(a) || a.id === opt.ignore) continue;
    var s = mins(a.time), e = s + (a.dur || 45);
    if (start < e && s < end) return false;
  }
  return true;
}
function slotState(date, bsel, t, dur, ignore) {
  if (bsel === 'any') {
    for (var i = 0; i < REAL_BARBERS.length; i++) if (isFree(date, REAL_BARBERS[i], t, dur, { ignore: ignore })) return { free: true, barber: REAL_BARBERS[i] };
    return { free: false };
  }
  return { free: isFree(date, bsel, t, dur, { ignore: ignore }), barber: bsel };
}
// Primer hueco libre de hoy desde "ahora" (clientes sin cita)
function nextFree(b, dur) {
  var h = hoursFor(TODAY); if (h.off) return null;
  var t = Math.max(NOW, h.open);
  while (t + dur <= h.close + 15) {
    if (isFree(TODAY, b, hhmm(t), dur, { allowNow: true })) return t;
    t = t % 5 ? Math.ceil(t / 5) * 5 : t + 5;
  }
  return null;
}
function minutesUntil(a) {
  var days = Math.round((dt(a.date) - dt(TODAY)) / 864e5);
  return days * 1440 + mins(a.time) - NOW;
}
function canChange(a) { return live(a) && minutesUntil(a) >= 120; }
function weeksAgo(days) { return Math.round(days / 7); }
function isDue(c) {
  if (!c.hist || !c.hist.length) return false;
  var last = c.hist[0][0];
  if (last <= c.freq * 7 + 2) return false;
  return !allAppts().some(function (a) { return a.client === c.name && live(a) && a.date >= TODAY; });
}

// ---------- Navegación ----------
function freshUi() { return { stack: ['home'], mode: 'cliente', ownerTab: 'agenda', agendaDate: TODAY, agendaFilter: 'all', msg: null, clientId: null, clientQuery: '', cliSeg: 'todos', citaId: null, editSvc: null, wi: null, blk: null, flash: null, newClientBooking: null }; }
var ui = freshUi();
var CLIENT_SCREENS = { home: 1, servicio: 1, horario: 1, datos: 1, confirmacion: 1, tucita: 1 };
var OWNER_TABS = [['agenda', 'calendar-dots', 'Agenda'], ['resumen', 'chart-bar', 'Resumen'], ['recordatorios', 'bell', 'Recordatorios'], ['clientes', 'users', 'Clientes'], ['mipagina', 'storefront', 'Mi negocio']];
var screensEl = document.getElementById('screens');
var navEl = document.getElementById('ownernav');
var barEl = document.getElementById('demobar');
var current = null;

function currentScreen() { return ui.stack[ui.stack.length - 1]; }
function go(name, opts) {
  opts = opts || {};
  if (opts.replace) ui.stack[ui.stack.length - 1] = name; else ui.stack.push(name);
  try { history.pushState({ i: ui.stack.length }, ''); } catch (e) {}
  render(opts.back ? 'back' : 'fwd');
}
function back() {
  if (ui.stack.length > 1) { ui.stack.pop(); render('back'); return true; }
  return false;
}
window.addEventListener('popstate', function () {
  if (!document.getElementById('sheetbg').hidden) { closeSheet(); try { history.pushState({ i: 1 }, ''); } catch (e) {} return; }
  if (ui.stack.length > 1) { ui.stack.pop(); render('back'); }
  else { try { history.pushState({ i: 1 }, ''); } catch (e) {} }
});
try { history.replaceState({ i: 1 }, ''); history.pushState({ i: 1 }, ''); } catch (e) {}

function lastEventDate() { var e = store.events[store.events.length - 1]; return e ? e.date : null; }
function setMode(mode) {
  if (mode === ui.mode && !!CLIENT_SCREENS[currentScreen()] === (mode === 'cliente')) return;
  ui.mode = mode;
  if (mode === 'dueno') {
    ui.stack = ['agenda']; ui.ownerTab = 'agenda';
    if (store.unseen && lastEventDate() && dayList().indexOf(lastEventDate()) >= 0) ui.agendaDate = lastEventDate();
    store.unseen = 0; save();
  } else ui.stack = ['home'];
  render('fade');
}
function ownerGo(tab) { ui.ownerTab = tab; ui.stack = [tab]; render('fade'); }

// ---------- Render ----------
function render(anim) {
  var name = currentScreen();
  if (!SCREENS[name]) { ui.stack = ['home']; name = 'home'; }
  var isOwner = !CLIENT_SCREENS[name];
  ui.mode = isOwner ? 'dueno' : 'cliente';
  for (var i = 0; i < OWNER_TABS.length; i++) if (OWNER_TABS[i][0] === name) ui.ownerTab = name;
  var html = SCREENS[name]();
  var el = document.createElement('section');
  el.className = 'scr' + (name === 'home' ? ' home dark-bg' : '') + (name === 'mensaje' ? ' msg-scr' : '');
  el.dataset.screen = name;
  el.innerHTML = html;
  var prev = current;
  screensEl.appendChild(el);
  if (anim === 'fwd') el.classList.add('enter-r');
  else if (anim === 'back') el.classList.add('enter-l');
  else if (anim === 'fade') el.classList.add('fade');
  void el.offsetWidth;
  requestAnimationFrame(function () {
    el.classList.remove('enter-r', 'enter-l', 'fade');
    if (prev) {
      if (anim === 'fwd') prev.classList.add('exit-l');
      else if (anim === 'back') prev.classList.add('exit-r');
      else prev.classList.add('fade');
      setTimeout(function () { if (prev.parentNode) prev.parentNode.removeChild(prev); }, 340);
    }
  });
  if (!anim && prev && prev.parentNode) prev.parentNode.removeChild(prev);
  current = el;
  store.ui = { stack: ui.stack, agendaDate: ui.agendaDate, agendaFilter: ui.agendaFilter, msg: ui.msg, clientId: ui.clientId, newClientBooking: ui.newClientBooking, citaId: ui.citaId, editSvc: ui.editSvc, cliSeg: ui.cliSeg, ownerTab: ui.ownerTab };
  save();
  Array.prototype.forEach.call(screensEl.querySelectorAll('.scr'), function (s) { if (s !== el && s !== prev && s.parentNode) s.parentNode.removeChild(s); });

  var light = name === 'home';
  barEl.classList.toggle('light', light);
  barEl.classList.toggle('dark', !light);
  Array.prototype.forEach.call(barEl.querySelectorAll('.seg-b'), function (b) { b.classList.toggle('on', b.dataset.mode === ui.mode); });
  var badge = document.getElementById('badge');
  badge.hidden = !store.unseen || isOwner;
  badge.textContent = store.unseen;

  // En pantallas con barra de acción abajo (p. ej. cliente sin cita) no se muestran las pestañas
  if (isOwner && !el.querySelector('.bottom')) {
    navEl.hidden = false;
    navEl.innerHTML = OWNER_TABS.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (t[0] === ui.ownerTab ? 'on' : '') + '">' + ic(t[1], 23) + '<span>' + t[2] + '</span></button>'; }).join('');
  } else navEl.hidden = true;

  bind(el, name);
  if (name === 'agenda') {
    var nc = el.querySelector('.card.flash') || el.querySelector('.card.new') || el.querySelector('.card.chg');
    if (nc) setTimeout(function () { nc.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 380);
  }
}

function topFlow(step) {
  var st = '';
  for (var i = 1; i <= 3; i++) st += '<span class="' + (i <= step ? 'on' : '') + '"></span>';
  return '<div class="top"><button class="back" data-back aria-label="Atrás">' + ic('arrow-left', 19) + '</button><div class="brand-mini">' + B.mini + '</div><div class="steps">' + (step ? st : '') + '</div></div>';
}
function logo(size) { return mono(size, 'var(--ink)', B.logo); }

// ---------- Pantallas del cliente ----------
var SCREENS = {};
function hoursTxt() {
  var h = store.hours;
  return 'Lun a sáb ' + t12p(h.wk.o) + ' – ' + t12p(h.wk.c) + '<br>Domingo ' + (h.sun.off ? 'cerrado' : t12p(h.sun.o) + ' – ' + t12p(h.sun.c));
}
function openTxt() {
  var h = hoursFor(TODAY);
  if (businessClosed(TODAY)) return ['Hoy cerramos', false];
  if (NOW < h.open) return ['Abre hoy ' + aLas(hhmm(h.open)), false];
  if (NOW >= h.close) return ['Ya cerramos por hoy', false];
  return ['Abierto · cierra ' + t12p(hhmm(h.close)), true];
}
function plainName(s) { return String(s.name || '').replace(/\*/g, ''); }
function svcName(s) { return esc(s.name).replace(/\*([^*]+)\*/g, '<i>$1</i>'); }

SCREENS.home = function () {
  function fsvc(s) { return '<button class="svc" data-svc="' + s.id + '">' + ic(s.icon, 22) + '<div class="n">' + svcName(s) + '</div><div class="p">' + money(s.price) + '</div><div class="d">' + durTxt(s.dur) + '</div></button>'; }
  var o = openTxt();
  return '<div class="scroll">'
    + '<div class="hero"><button class="ig" aria-label="Instagram">' + ic('instagram-logo', 18) + '</button>'
    + '<div class="open' + (o[1] ? '' : ' closed') + '"><span class="dot"></span>' + o[0] + '</div>'
    + '<div class="brand">' + logo(60) + '<div class="kicker">' + B.kicker + '</div><h1>' + B.h1 + '</h1><div class="tag">' + B.tag + '</div></div></div>'
    + '<div class="home-body"><div class="facts">'
    + '<div>' + ic('map-pin', 17) + '<span>' + B.address + '</span></div>'
    + '<div>' + ic('clock', 17) + '<span>' + hoursTxt() + '</span></div>'
    + '</div><div class="cta"><button class="btn primary" data-go="servicio">' + ic('calendar-plus', 20) + 'Agendar cita</button></div>'
    + '<div class="svcs"><div class="hd"><h2>Servicios destacados</h2><button data-go="servicio">Ver todos ' + ic('arrow-right', 14) + '</button></div><div class="grid">'
    + store.services.slice(0, 3).map(fsvc).join('')
    + '</div></div>'
    + '<div class="home-foot"><button class="btn" data-mode-go="dueno">' + ic('calendar-dots', 19) + '' + ownerSee() + '</button>'
    + (canSwitch() ? '<button class="brandlink" data-brands>' + ic('swatches', 16) + 'Ver con otra marca</button>' : '')
    + '<div class="home-tag">Demo · datos de ejemplo</div></div>'
    + '</div></div>';
};

SCREENS.servicio = function () {
  var d = store.draft;
  if (!store.services.some(function (s) { return s.id === d.service; })) d.service = store.services[0].id;
  var rows = store.services.map(function (s) {
    var sel = d.service === s.id;
    var dd = durTxt(s.dur) + (s.note ? ' · ' + esc(s.note) : '');
    return '<button class="row' + (sel ? ' sel' : '') + '" data-svc="' + s.id + '" aria-pressed="' + sel + '"><div class="ibox">' + ic(s.icon, 22) + '</div><div class="t"><div class="n">' + svcName(s) + '</div><div class="d">' + ic('clock', 13) + dd + '</div></div><div class="p">' + money(s.price) + '</div><div class="radio">' + (sel ? ic('check', 13) : '') + '</div></button>';
  }).join('');
  var s = svc(d.service);
  return topFlow(1) + '<div class="scroll pb-cta"><div class="wrap"><div class="eyebrow lbl">Paso 1 de 3</div><div class="h1">¿Qué te<br>vamos a hacer?</div><div class="list">' + rows + '</div></div></div>'
    + '<div class="bottom"><div class="sum"><span>' + svcName(s) + ' · ' + durTxt(s.dur) + '</span><b>' + money(s.price) + '</b></div><button class="btn primary" data-go="horario">Continuar ' + ic('arrow-right', 18) + '</button></div>';
};

SCREENS.horario = function () {
  var d = store.draft, s = svc(d.service), rs = store.resched ? findAppt(store.resched) : null;
  var ign = rs ? rs.id : null;
  var bbs = BARBERS.map(function (b) {
    var sel = d.barber === b.id;
    var av = b.id === 'any' ? '<div class="av" style="width:46px;height:46px;background:var(--soft2)">' + ic('users-three', 22, 'var(--ink)') + '</div>'
      : '<div class="av" style="width:46px;height:46px;background:' + b.bg + ';color:' + b.fg + ';font-size:16px">' + b.ini + '</div>';
    return '<button class="bb' + (sel ? ' sel' : '') + '" data-barber="' + b.id + '">' + av + '<div class="n">' + (b.id === 'any' ? 'Sin<br>preferencia' : esc(b.short)) + '</div><div class="r">' + b.role + '</div></button>';
  }).join('');
  var days = dayList().map(function (ds) {
    var x = dt(ds);
    var none = !slotsFor(ds).some(function (t) { return slotState(ds, d.barber, t, s.dur, ign).free; });
    return '<button class="day' + (d.date === ds ? ' sel' : '') + (none ? ' none' : '') + '" data-date="' + ds + '"><span class="w">' + DOW[x.getDay()] + '</span><span class="d">' + x.getDate() + '</span></button>';
  }).join('');
  var slots = slotsFor(d.date);
  var anyFree = false;
  var sl = slots.map(function (t) {
    var st = slotState(d.date, d.barber, t, s.dur, ign);
    if (st.free) anyFree = true;
    var sel = st.free && d.time === t;
    return '<button class="slot' + (!st.free ? ' busy' : '') + (sel ? ' sel' : '') + '" data-time="' + t + '"' + (!st.free ? ' disabled aria-label="' + t12(t) + ' no disponible"' : '') + '>' + t12(t) + '</button>';
  }).join('');
  var timeOk = d.time && slotState(d.date, d.barber, d.time, s.dur, ign).free;
  var dx = dt(d.date);
  var emptyMsg = businessClosed(d.date) ? 'Este día está cerrado. Prueba con otro día.'
    : (d.barber !== 'any' && dayOff(d.date, d.barber)) ? esc(barber(d.barber).short) + ' descansa este día. Prueba con otro día o con alguien más.'
    : 'Ya no hay horarios libres este día. Prueba con otro día o con alguien más.';
  var sumTxt = timeOk ? cap(DOWL[dx.getDay()]) + ' ' + dx.getDate() + ' · ' + t12p(d.time) + ' · ' + (d.barber === 'any' ? 'Sin preferencia' : esc(barber(d.barber).short)) : 'Elige una hora disponible';
  return topFlow(2) + '<div class="scroll pb-cta"><div class="wrap">'
    + (rs ? '<div class="rbanner">' + ic('arrows-clockwise', 18) + '<span>Estás cambiando tu cita del <b>' + shortDate(rs.date) + ' · ' + t12p(rs.time) + '</b>. Elige el nuevo horario.</span></div>' : '<div class="eyebrow lbl">Paso 2 de 3</div>')
    + '<div class="h1">¿Con quién<br>y a qué hora?</div>'
    + '<div class="sec"><h3>' + B.staffWord + '</h3></div><div class="barbers">' + bbs + '</div>'
    + '<div class="sec"><h3>Día</h3><span class="m">' + cap(MON[dx.getMonth()]) + ' ' + dx.getFullYear() + '</span></div><div class="days">' + days + '</div>'
    + '<div class="sec"><h3>Hora · ' + DOWL[dx.getDay()] + ' ' + dx.getDate() + '</h3><span class="m2">' + svcName(s) + '</span></div>'
    + (anyFree ? '<div class="slots">' + sl + '</div>' : '<div class="empty">' + emptyMsg + '</div>')
    + '<div class="legend"><span><i class="sw"></i>Libre</span><span><i class="sw busy"></i>No disponible</span><span><i class="sw mine"></i>Tu hora</span></div>'
    + '</div></div>'
    + '<div class="bottom"><div class="sum"><span>' + sumTxt + '</span><b>' + money(s.price) + '</b></div><button class="btn primary" data-go="datos"' + (timeOk ? '' : ' disabled') + '>Continuar ' + ic('arrow-right', 18) + '</button></div>';
};

function assignedBarber() {
  var d = store.draft, s = svc(d.service);
  if (d.barber !== 'any') return d.barber;
  var st = slotState(d.date, 'any', d.time, s.dur, store.resched);
  return st.barber || 'ch';
}

SCREENS.datos = function () {
  var d = store.draft, s = svc(d.service), b = barber(assignedBarber()), rs = store.resched ? findAppt(store.resched) : null;
  var card = '<div class="res"><div class="k">' + (rs ? 'Tu nuevo horario' : 'Tu cita') + '</div><div class="pr">' + money(rs ? rs.price : s.price) + '</div><div class="s">' + svcName(s) + '</div><div class="m">'
    + '<div>' + ic('calendar-blank', 16) + cap(longDate(d.date)) + ' · ' + t12p(d.time) + '</div>'
    + '<div>' + ic('user', 16) + 'Con ' + esc(b.name) + (d.barber === 'any' ? ' (asignado)' : '') + ' · ' + durTxt(s.dur) + '</div></div>'
    + '<div class="wm">' + ic(s.icon || 'scissors', 110) + '</div></div>';
  if (rs) {
    return topFlow(3) + '<div class="scroll pb-cta"><div class="wrap"><div class="eyebrow lbl">Cambio de cita</div><div class="h1">¿Confirmamos<br>el cambio?</div>'
      + '<div class="was">' + ic('calendar-x', 17) + '<span>Antes: <s>' + cap(shortDate(rs.date)) + ' · ' + t12p(rs.time) + ' con ' + esc(barber(rs.barber).short) + '</s></span></div>'
      + card
      + '<div class="note">' + ic('info', 17, null, 'margin-top:1px') + '<span>Tu horario anterior se libera al confirmar. Te mandamos el cambio por <i>WhatsApp</i>, ' + esc(firstName(rs.client)) + '.</span></div>'
      + '</div></div>'
      + '<div class="bottom"><button class="btn primary" data-confirm>' + ic('check', 19) + 'Confirmar cambio</button></div>';
  }
  return topFlow(3) + '<div class="scroll pb-cta"><div class="wrap"><div class="eyebrow lbl">Paso 3 de 3</div><div class="h1">¿A nombre<br>de quién?</div>'
    + '<div class="sub" style="margin-top:10px">Solo tu nombre y tu <i>WhatsApp</i>. No necesitas crear cuenta ni bajar ninguna <i>app</i>.</div>'
    + card
    + '<div class="form">'
    + '<div class="f"><label for="f-name">Tu nombre</label><div class="inp">' + ic('user', 19) + '<input id="f-name" autocomplete="name" value="' + esc(d.name) + '" placeholder="Nombre y apellido"></div></div>'
    + '<div class="f"><label for="f-phone">Tu <i>WhatsApp</i></label><div class="inp"><span class="pre">+52</span><input id="f-phone" type="tel" inputmode="tel" autocomplete="tel" value="' + esc(d.phone) + '" placeholder="222 000 0000"></div></div>'
    + '<div class="f"><label for="f-notes">¿Algo que debamos saber? <span style="font-weight:400;color:var(--muted)">(opcional)</span></label><div class="inp"><input id="f-notes" value="' + esc(d.notes) + '" placeholder="Ej. cómo te gusta"></div></div>'
    + '</div><div class="err" id="err" hidden></div>'
    + '<div class="note">' + ic('lock-simple', 17, null, 'margin-top:1px') + '<span>Usamos tu número solo para confirmar tu cita y mandarte el recordatorio.</span></div>'
    + '</div></div>'
    + '<div class="bottom"><button class="btn primary" data-confirm>' + ic('check', 19) + 'Confirmar cita</button></div>';
};

function citaUrl(a) { return DEMO_URL + '#cita-' + a.id; }
function ticket(a, pill) {
  var s = svc(a.service), b = barber(a.barber);
  return '<div class="ticket' + (a.status === 'cancelada' ? ' cxl' : '') + '"><div class="hd"><div class="n">' + svcName(s) + (pill || '') + '</div><div class="p">' + money(a.price) + '</div></div><div class="perf"></div><div class="dl">'
    + '<div class="r">' + ic('calendar-blank', 19, 'var(--ink)') + '<span class="k">Día</span><span class="v">' + cap(longDate(a.date)) + '</span></div>'
    + '<div class="r">' + ic('clock', 19, 'var(--ink)') + '<span class="k">Hora</span><span class="v">' + t12p(a.time) + ' · ' + durTxt(a.dur) + '</span></div>'
    + '<div class="r">' + ic('user', 19, 'var(--ink)') + '<span class="k">' + B.staffWord + '</span><span class="v">' + esc(b.name) + '</span></div>'
    + (a.phone ? '<div class="r">' + ic('phone', 19, 'var(--ink)') + '<span class="k"><i>WhatsApp</i></span><span class="v">+52 ' + esc(a.phone) + '</span></div>' : '')
    + '<div class="r">' + ic('map-pin', 19, 'var(--ink)') + '<span class="k">Dónde</span><span class="v">' + B.short + '</span></div>'
    + '</div></div>';
}

SCREENS.confirmacion = function () {
  var bk = store.lastBooking ? findAppt(store.lastBooking) : null;
  if (!bk) { ui.stack = ['home']; return SCREENS.home(); }
  var chg = store.lastAction === 'cambio';
  return '<div class="scroll"><div class="topc">' + logo(30) + '<div class="t">' + B.mini + '</div></div>'
    + '<div class="ok"><div class="ring">' + ic('check', 36) + '</div><div class="h1">' + (chg ? '¡Listo, cambiamos tu cita!' : '¡Listo, te esperamos!') + '</div>'
    + '<div class="sub">' + (chg ? 'Tu nuevo horario quedó apartado, ' : 'Tu cita quedó apartada, ') + esc(firstName(bk.client)) + '. Te mandamos la confirmación por <i>WhatsApp</i>.</div></div>'
    + ticket(bk)
    + '<div class="acts"><button class="btn dark" data-ics>' + ic('calendar-plus', 20) + 'Agregar a mi calendario</button>'
    + '<button class="btn outline" data-map>' + ic('navigation-arrow', 19) + 'Cómo llegar</button></div>'
    + '<div class="plink"><div class="pl-h">' + ic('link', 17) + 'Tu liga personal</div><div class="pl-u">' + esc(citaUrl(bk)) + '</div>'
    + '<button class="btn outline" data-cita="' + bk.id + '">' + ic('pencil-simple', 18) + 'Cambiar o cancelar mi cita</button>'
    + '<div class="pl-n">También te llega en el <i>WhatsApp</i> de confirmación. Puedes cambiarla hasta 2 horas antes.</div></div>'
    + '<button class="owner-cta" data-mode-go="dueno"><div class="t"><div class="a">' + ownerSee() + '</div><div class="b">' + (chg ? 'El cambio ya aparece en la agenda.' : 'Tu cita ya aparece en la agenda ' + (B.id === 'alba' ? 'del salón' : B.id === 'lila' ? 'del estudio' : 'de la barbería') + '.') + '</div></div><div class="go">' + ic('arrow-right', 19, '#fff') + '</div></button>'
    + '<div class="folio">FOLIO ' + B.folio + '-' + bk.date.slice(5).replace('-', '') + '-' + bk.time.replace(':', '') + '</div>'
    + '<button class="linkbtn" data-again>Agendar otra cita</button>'
    + '<div style="height:24px"></div></div>';
};

SCREENS.tucita = function () {
  var a = findAppt(ui.citaId);
  if (!a) { ui.stack = ['home']; return SCREENS.home(); }
  var cx = a.status === 'cancelada';
  var pill = cx ? '<span class="stp cxl">Cancelada</span>' : a.status === 'reagendada' ? '<span class="stp">Reagendada</span>' : '<span class="stp good">Confirmada</span>';
  var acts;
  if (cx) acts = '<div class="note">' + ic('info', 17, null, 'margin-top:1px') + '<span>Tu horario quedó libre. Cuando quieras, puedes apartar otro.</span></div><div class="acts"><button class="btn primary" data-again>' + ic('calendar-plus', 19) + 'Agendar otra cita</button></div>';
  else if (canChange(a)) acts = '<div class="rule">' + ic('clock', 17) + '<span>Puedes cambiarla o cancelarla <b>hasta 2 horas antes</b>.</span></div>'
    + '<div class="acts"><button class="btn primary" data-resched="' + a.id + '">' + ic('arrows-clockwise', 19) + 'Cambiar día u hora</button><button class="btn outline danger" data-cancel="' + a.id + '">' + ic('x-circle', 19) + 'Cancelar cita</button></div>';
  else acts = '<div class="rule warn">' + ic('warning-circle', 17) + '<span>Faltan menos de 2 horas para tu cita, ya no se puede cambiar en línea. Escríbenos por <i>WhatsApp</i>.</span></div>'
    + '<div class="acts"><a class="btn outline" href="https://wa.me/?text=' + encodeURIComponent('Hola, tengo cita hoy ' + aLas(a.time) + ' y necesito cambiarla.') + '" target="_blank" rel="noopener">' + ic('whatsapp-logo', 19) + 'Escribir por <i>WhatsApp</i></a></div>';
  return topFlow(0) + '<div class="scroll"><div class="wrap">'
    + '<div class="eyebrow lbl">Tu cita</div><div class="h1">' + (cx ? 'Tu cita está<br>cancelada' : 'Hola, ' + esc(firstName(a.client)) + '.<br>Esta es tu cita') + '</div>'
    + ticket(a, pill) + acts
    + '<div style="height:28px"></div></div></div>';
};

// ---------- Pantallas del dueño ----------
function ownerHead(backSub) {
  if (backSub) return '<div class="obar"><button class="back" data-back aria-label="Atrás" style="width:36px;height:36px">' + ic('arrow-left', 17) + '</button><div class="l" style="gap:8px">' + logo(30) + '<div class="n">' + esc(B.label) + '<small>' + backSub + '</small></div></div><div></div></div>';
  return '<div class="obar"><div class="l">' + logo(34) + '<div class="n">' + esc(B.label) + '<small>Panel del negocio</small></div></div><div class="chip-owner">' + esc(B.owner) + '</div></div>';
}
function pageTitle(eyebrow, title) { return '<div class="eyebrow" style="margin-top:8px;margin-bottom:6px">' + eyebrow + '</div><div class="h1" style="font-size:27px">' + title + '</div>'; }
function blockLabel(k) { return k.kind === 'comida' ? 'Comida' : k.kind === 'dia' ? 'Día libre' : 'Bloqueado'; }
function whoLabel(w) { return w === 'all' ? 'Todo el equipo' : barber(w).short; }

SCREENS.agenda = function () {
  var date = ui.agendaDate, f = ui.agendaFilter;
  var all = apptsOn(date), act = all.filter(live);
  var list = apptsOn(date, f);
  var income = act.reduce(function (t, a) { return t + a.price; }, 0);
  var attended = act.filter(function (a) { return date === TODAY && mins(a.time) + a.dur <= NOW; }).length;
  var dx = dt(date);
  var items = list.map(function (a) { return { m: mins(a.time), a: a }; });
  store.blocks.forEach(function (k) {
    if (k.kind === 'dia' || !blockApplies(k, date)) return;
    if (f !== 'all' && k.who !== 'all' && k.who !== f) return;
    items.push({ m: mins(k.from), k: k });
  });
  items.sort(function (x, y) { return x.m - y.m || (x.a ? 0 : 1) - (y.a ? 0 : 1); });
  var rows = items.map(function (it) {
    if (it.k) {
      var k = it.k;
      return '<div class="ap"><div class="t">' + t12(k.from) + '<small>' + per(k.from) + '</small></div><div class="ln"></div>'
        + '<div class="card blk">' + ic(k.kind === 'comida' ? 'coffee' : 'lock', 18) + '<div style="min-width:0"><div class="c">' + blockLabel(k) + ' · ' + esc(whoLabel(k.who)) + '</div><div class="s">' + rangeTxt(k.from, k.to) + ' · nadie puede agendar</div></div></div></div>';
    }
    var a = it.a, b = barber(a.barber), s = svc(a.service);
    var cx = a.status === 'cancelada';
    var pills = (a.isNew && !cx && a.status !== 'reagendada' ? '<span class="pill-new">Nueva</span>' : '')
      + (a.walkin ? '<span class="pill wi">Sin cita</span>' : '')
      + (a.status === 'reagendada' ? '<span class="pill chg">Reagendada</span>' : '')
      + (cx ? '<span class="pill cxl">Cancelada por ' + (B.fem ? 'la clienta' : 'el cliente') + '</span>' : '');
    var sub = svcName(s) + ' · ' + money(a.price) + (a.status === 'reagendada' && a.prev ? '<br><span class="was-s">Antes: ' + shortDate(a.prev.date) + ', ' + t12p(a.prev.time) + '</span>' : '') + (a.walkin ? '<br><span class="was-s">Llegó sin cita</span>' : '');
    return '<div class="ap' + (cx ? ' cx' : '') + '"><div class="t">' + t12(a.time) + '<small>' + per(a.time) + '</small></div><div class="ln"></div>'
      + '<button class="card' + (a.isNew && !cx ? ' new' : '') + (a.status === 'reagendada' ? ' chg' : '') + (cx ? ' cxl' : '') + (a.walkin ? ' wi' : '') + (ui.flash === a.id ? ' flash' : '') + '" data-client-name="' + esc(a.client) + '" style="border-left-color:' + (cx ? 'var(--line)' : b.col) + '"><div style="min-width:0"><div class="c">' + esc(a.client) + '</div>' + (pills ? '<div class="pills">' + pills + '</div>' : '') + '<div class="s">' + sub + '</div></div>'
      + '<div class="b"><span class="av" style="background:' + b.bg + ';color:' + b.fg + '">' + b.ini + '</span>' + esc(b.short) + '</div></button></div>';
  }).join('');
  ui.flash = null;
  var filters = [['all', 'Todos', '']].concat(REAL_BARBERS.map(function (id) { var b = barber(id); return [id, b.short, b.col]; })).map(function (x) {
    return '<button data-filter="' + x[0] + '" class="' + (f === x[0] ? 'on' : '') + '">' + (x[2] ? '<i class="d" style="background:' + x[2] + '"></i>' : '') + esc(x[1]) + '</button>';
  }).join('');
  var days = dayList(), idx = days.indexOf(date);
  var rel = idx === 0 ? 'Agenda del día' : idx === 1 ? 'Agenda de mañana' : 'Agenda';
  var news = all.filter(function (a) { return a.isNew || a.status; }).map(function (a) {
    if (a.status === 'cancelada') return '<div>' + ic('x-circle', 17) + '<span><b>Cancelada por ' + (B.fem ? 'la clienta' : 'el cliente') + ':</b> ' + esc(a.client) + ', ' + t12p(a.time) + ' (el horario ya quedó libre)</span></div>';
    if (a.status === 'reagendada') return '<div>' + ic('arrows-clockwise', 17) + '<span><b>Reagendada:</b> ' + esc(a.client) + ' pasó ' + (a.prev ? 'del ' + shortDate(a.prev.date) + ', ' + t12p(a.prev.time) + ', ' : '') + 'al ' + shortDate(a.date) + ', ' + t12p(a.time) + '</span></div>';
    return '<div>' + ic('sparkle', 17) + '<span><b>Nueva cita en línea:</b> ' + esc(a.client) + ' · ' + t12p(a.time) + '</span></div>';
  }).join('');
  var offs = REAL_BARBERS.filter(function (id) { return dayOff(date, id); });
  var working = REAL_BARBERS.length - offs.length;
  return '<div class="scroll pb-nav">' + ownerHead() + '<div class="pad">'
    + '<div class="hd"><div><div class="eyebrow">' + rel + '</div><div class="h1" style="font-size:27px">' + cap(DOWL[dx.getDay()]) + ' ' + dx.getDate() + '<br>de ' + MON[dx.getMonth()] + '</div></div>'
    + '<div class="datenav"><button data-day="-1" aria-label="Día anterior"' + (idx <= 0 ? ' disabled' : '') + '>' + ic('caret-left', 16) + '</button><button data-day="1" aria-label="Día siguiente"' + (idx >= days.length - 1 ? ' disabled' : '') + '>' + ic('caret-right', 16) + '</button></div></div>'
    + '<div class="oacts"><button class="btn primary" data-walkin>' + ic('plus', 19) + 'Sin cita</button><button class="btn outline" data-go="bloqueos">' + ic('lock', 18) + 'Bloquear horario</button></div>'
    + (news ? '<div class="newbanner list">' + news + '</div>' : '')
    + '<div class="stats">'
    + '<div class="st dark"><div class="k">' + ic('coins', 14) + 'Ingreso estimado</div><div class="v">' + money(income) + '</div><div class="s">Con todas las citas</div></div>'
    + '<div class="st"><div class="k">' + ic('calendar-check', 14) + 'Citas</div><div class="v">' + act.length + '</div><div class="s">' + (date === TODAY ? attended + ' atendidas' : 'agendadas') + '</div></div>'
    + '<div class="st"><div class="k">' + ic('users-three', 14) + B.staffPl + '</div><div class="v">' + working + '</div><div class="s">en turno</div></div>'
    + '</div>'
    + '<div class="filters">' + filters + '</div>'
    + (offs.length ? '<div class="offline">' + ic('calendar-x', 17) + '<span>' + offs.map(function (id) { return esc(barber(id).short); }).join(' y ') + (offs.length > 1 ? ' descansan' : ' descansa') + ' este día.</span></div>' : '')
    + '<div class="sec"><h3>' + (date === TODAY ? 'Todo el día · ahora ' + nowTxt() : 'Todo el día') + '</h3></div>'
    + (rows ? '<div class="tl">' + rows + '</div>' : '<div class="empty">Sin citas este día.</div>')
    + '</div></div>';
};

// Cliente sin cita
function wiState() {
  if (!ui.wi) ui.wi = { who: 'any', service: store.services[0].id, name: '', phone: '', more: false };
  if (!store.services.some(function (s) { return s.id === ui.wi.service; })) ui.wi.service = store.services[0].id;
  return ui.wi;
}
function wiPick(who, dur) {
  if (who !== 'any') { var t = nextFree(who, dur); return t == null ? null : { b: who, t: t }; }
  var best = null;
  REAL_BARBERS.forEach(function (id) { var t = nextFree(id, dur); if (t != null && (!best || t < best.t)) best = { b: id, t: t }; });
  return best;
}
function availTxt(t) { return t == null ? 'Hoy ya no tiene espacio' : t <= NOW ? 'Libre ahora' : 'Libre ' + aLas(hhmm(t)); }
SCREENS.sincita = function () {
  var w = wiState(), s = svc(w.service);
  var chips = BARBERS.map(function (b) {
    var p = wiPick(b.id, s.dur);
    var av = b.id === 'any' ? '<div class="av" style="width:40px;height:40px;background:var(--soft2)">' + ic('users-three', 20, 'var(--ink)') + '</div>'
      : '<div class="av" style="width:40px;height:40px;background:' + b.bg + ';color:' + b.fg + ';font-size:14px">' + b.ini + '</div>';
    return '<button class="wib' + (w.who === b.id ? ' sel' : '') + (p ? '' : ' off') + '" data-wiwho="' + b.id + '">' + av + '<div class="n">' + (b.id === 'any' ? (B.fem ? 'La primera libre' : 'El primero libre') : esc(b.short)) + '</div><div class="r' + (p && p.t <= NOW ? ' now' : '') + '">' + (b.id === 'any' && p ? 'Con ' + esc(barber(p.b).short) + ' · ' + (p.t <= NOW ? 'ahora' : t12p(hhmm(p.t))) : availTxt(p ? p.t : null)) + '</div></button>';
  }).join('');
  var rows = store.services.map(function (x) {
    var sel = x.id === w.service;
    return '<button class="row sm' + (sel ? ' sel' : '') + '" data-wisvc="' + x.id + '"><div class="t"><div class="n">' + svcName(x) + '</div><div class="d">' + ic('clock', 13) + durTxt(x.dur) + '</div></div><div class="p">' + money(x.price) + '</div><div class="radio">' + (sel ? ic('check', 13) : '') + '</div></button>';
  }).join('');
  var p = wiPick(w.who, s.dur);
  var sum = !p ? 'Hoy ya no hay espacio con ' + (w.who === 'any' ? 'nadie' : esc(barber(w.who).short))
    : (p.t <= NOW ? '<b class="now">Ahora mismo</b> · ' + nowTxt() : 'Disponible ' + aLas(hhmm(p.t)).replace(/^(a las? )(.*)$/, '$1<b>$2</b>')) + ' · ' + esc(barber(p.b).short);
  return '<div class="scroll pb-cta">' + ownerHead(B.fem ? 'Clienta sin cita' : 'Cliente sin cita') + '<div class="pad">'
    + pageTitle('Llegó sin cita', (B.fem ? 'Anótala' : 'Anótalo') + ' en<br>la agenda')
    + '<div class="sub" style="margin-top:8px">Apartamos el tiempo del servicio desde ahora, para que nadie más lo agende en línea.</div>'
    + '<div class="sec"><h3>¿Quién ' + (B.fem ? 'la' : 'lo') + ' atiende?</h3></div><div class="wigrid">' + chips + '</div>'
    + '<div class="sec"><h3>Servicio</h3></div><div class="list" style="margin-top:0">' + rows + '</div>'
    + '<div class="sec"><h3>Nombre y <i>WhatsApp</i> <span style="font-weight:400;color:var(--muted)">(opcional)</span></h3></div>'
    + '<div class="form" style="margin-top:0"><div class="f"><div class="inp">' + ic('user', 19) + '<input id="wi-name" autocomplete="off" value="' + esc(w.name) + '" placeholder="Nombre"></div></div>'
    + '<div class="f"><div class="inp"><span class="pre">+52</span><input id="wi-phone" type="tel" inputmode="tel" autocomplete="off" value="' + esc(w.phone) + '" placeholder="222 000 0000"></div></div></div>'
    + '<div class="helper">' + ic('bell', 15) + '<span>Para mandarle su próximo recordatorio. Si los anotas, queda en tu lista de ' + (B.fem ? 'clientas' : 'clientes') + '.</span></div>'
    + '</div></div>'
    + '<div class="bottom"><div class="sum"><span>' + sum + '</span><b>' + money(s.price) + '</b></div><button class="btn primary" data-wisave' + (p ? '' : ' disabled') + '>' + ic('check', 19) + 'Anotar en la agenda</button></div>';
};

// Resumen semanal
function weekStart() { var d = dt(TODAY), w = (d.getDay() + 6) % 7; return addDays(TODAY, -w); }
SCREENS.resumen = function () {
  var ws = weekStart(), we = addDays(ws, 6);
  var thisW = [12, 14, 11, 15, 18, 22, 7], lastW = [10, 13, 12, 13, 16, 19, 6];
  var tot = thisW.reduce(function (a, b) { return a + b; }, 0), totL = lastW.reduce(function (a, b) { return a + b; }, 0);
  var mix = [0.34, 0.26, 0.14, 0.1, 0.1, 0.06];
  var sv = store.services.slice(0, 6), wsum = 0, avg = 0;
  sv.forEach(function (s, i) { wsum += mix[i]; });
  sv.forEach(function (s, i) { avg += s.price * mix[i] / wsum; });
  var rev = Math.round(tot * avg / 10) * 10, revL = Math.round(totL * avg * 0.95 / 10) * 10;
  var demoCx = allAppts().filter(function (a) { return a.status === 'cancelada'; }).length;
  var cx = 3 + demoCx, cxL = 4, ns = 2, nsL = 4;
  function delta(a, b, goodUp) {
    var d = a - b, pct = b ? Math.round(d / b * 100) : 0, good = goodUp ? d >= 0 : d <= 0;
    if (d === 0) return '<span class="dl2 up">Igual que la pasada</span>';
    var txt = goodUp ? (d >= 0 ? '+' : '') + pct + '%' : (d > 0 ? '+' : '') + d;
    return '<span class="dl2 ' + (good ? 'up' : 'down') + '">' + ic(d >= 0 ? 'trend-up' : 'trend-down', 13) + txt + '</span>';
  }
  var max = Math.max.apply(null, thisW.concat(lastW)), best = thisW.indexOf(Math.max.apply(null, thisW));
  var names = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'], full = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  var todayIdx = (dt(TODAY).getDay() + 6) % 7;
  var bars = thisW.map(function (v, i) {
    return '<div class="bc' + (i === best ? ' best' : '') + '"><div class="bv">' + v + '</div><div class="bw"><i class="l" style="height:' + Math.round(lastW[i] / max * 100) + '%"></i><i class="t" style="height:' + Math.round(v / max * 100) + '%"></i></div><div class="bl' + (i === todayIdx ? ' td' : '') + '">' + names[i] + '</div></div>';
  }).join('');
  var hrs = [['10 a 12', 18], ['12 a 2', 16], ['2 a 4', 11], ['4 a 6', 24], ['6 a 8', 30]];
  var hmax = 30;
  var hrows = hrs.map(function (h, i) { return '<div class="hb' + (i === 4 ? ' best' : '') + '"><span class="k">' + h[0] + '</span><span class="tr"><i style="width:' + Math.round(h[1] / hmax * 100) + '%"></i></span><span class="v">' + h[1] + '</span></div>'; }).join('');
  var cnt = sv.map(function (s, i) { return { s: s, n: Math.round(tot * mix[i] / wsum) }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
  var srows = cnt.map(function (c, i) { return '<div class="sr"><div class="rk">' + (i + 1) + '</div><div class="i"><div class="n">' + svcName(c.s) + '</div><div class="tr"><i style="width:' + Math.round(c.n / cnt[0].n * 100) + '%"></i></div></div><div class="v"><b>' + c.n + '</b><small>' + money(c.n * c.s.price) + '</small></div></div>'; }).join('');
  var r1 = dt(ws), r2 = dt(we);
  var range = r1.getMonth() === r2.getMonth() ? r1.getDate() + ' al ' + r2.getDate() + ' de ' + MON[r2.getMonth()] : r1.getDate() + ' de ' + MON[r1.getMonth()] + ' al ' + r2.getDate() + ' de ' + MON[r2.getMonth()];
  return '<div class="scroll pb-nav">' + ownerHead() + '<div class="pad">'
    + pageTitle('Resumen de la semana', 'Del ' + range)
    + '<div class="sub" style="margin-top:6px">Comparado con la semana pasada. Cifras de ejemplo.</div>'
    + '<div class="kgrid">'
    + '<div class="kc dark"><div class="kl">' + ic('coins', 14) + 'Ingreso estimado</div><div class="v">' + money(rev) + '</div>' + delta(rev, revL, true) + '</div>'
    + '<div class="kc"><div class="kl">' + ic('calendar-check', 14) + 'Citas</div><div class="v">' + tot + '</div>' + delta(tot, totL, true) + '</div>'
    + '<div class="kc"><div class="kl">' + ic('user-circle-check', 14) + 'No llegaron</div><div class="v">' + ns + '</div>' + delta(ns, nsL, false) + '</div>'
    + '<div class="kc"><div class="kl">' + ic('x-circle', 14) + 'Cancelaciones</div><div class="v">' + cx + '</div>' + delta(cx, cxL, false) + '</div>'
    + '</div>'
    + '<div class="chart"><div class="ch-h"><h3>Citas por día</h3><div class="lg"><span><i class="l"></i>Pasada</span><span><i class="t"></i>Esta</span></div></div><div class="bars">' + bars + '</div>'
    + '<div class="ch-f">' + ic('calendar-dots', 15) + '<span>El día más lleno: <b>' + full[best] + '</b>, con ' + thisW[best] + ' citas.</span></div></div>'
    + '<div class="chart"><div class="ch-h"><h3>Horas más pedidas</h3><span class="m2">citas</span></div>' + hrows
    + '<div class="ch-f">' + ic('clock', 15) + '<span>La hora pico: <b>de 6 a 8 p.m.</b> Vale la pena tener a todo el equipo.</span></div></div>'
    + '<div class="chart"><div class="ch-h"><h3>Servicios más pedidos</h3><span class="m2">esta semana</span></div>' + srows + '</div>'
    + '</div></div>';
};

function reminderMsg(a) {
  var s = svc(a.service), b = barber(a.barber);
  var when = a.date === addDays(TODAY, 1) ? 'mañana ' + longDate(a.date) : longDate(a.date);
  return 'Hola ' + firstName(a.client) + ', te recordamos tu cita ' + when + ' ' + aLas(a.time) + ' en ' + B.full + ' (' + plainName(s).toLowerCase() + ' con ' + b.name + ').\n\n¿Nos confirmas? Responde 1 para confirmar.\nCambiar o cancelar tu cita: ' + citaUrl(a) + '\n\n' + B.short;
}
function returnMsg(c) {
  var w = weeksAgo(c.hist[0][0]);
  return 'Hola ' + firstName(c.name) + ', ¿cómo estás? Ya pasaron ' + w + ' semanas desde tu última ' + (B.visitWord === 'corte' ? 'visita' : B.visitWord) + ' en ' + B.full + '. ¿Te apartamos un lugar esta semana?\n\nAgenda aquí en un minuto: ' + DEMO_URL;
}

SCREENS.recordatorios = function () {
  var T = addDays(TODAY, 1);
  var list = apptsOn(T).filter(live).sort(function (a, b) { return mins(a.time) - mins(b.time); });
  var sent = list.filter(function (a) { return a.rem; }).length;
  var pend = list.filter(function (a) { return !a.rem; });
  var done = list.filter(function (a) { return a.rem; });
  var C = 2 * Math.PI * 25;
  var ring = '<div class="pring"><svg width="58" height="58" viewBox="0 0 58 58"><circle cx="29" cy="29" r="25" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="3"/><circle cx="29" cy="29" r="25" fill="none" stroke="var(--on-ink2)" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + (C * sent / Math.max(1, list.length)).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 29 29)"/></svg><div class="tx">' + sent + '/' + list.length + '</div></div>';
  function row(a) {
    var s = svc(a.service), b = barber(a.barber);
    return '<div class="rem' + (a.isNew ? ' new' : '') + '"><div class="tm"><b>' + t12(a.time) + '</b><small>' + per(a.time) + '</small></div>'
      + '<div class="i"><div class="c">' + esc(a.client) + (a.isNew ? '<span class="pill-new">Nueva</span>' : '') + (a.confirmed ? '<span class="conf">' + ic('check-circle', 12) + 'Confirmó</span>' : '') + '</div><div class="s">' + svcName(s) + ' · ' + esc(b.short) + '</div></div>'
      + (a.rem ? '<button class="sent" data-rem="' + a.id + '">' + ic('checks', 16, 'var(--ink)') + 'Enviado</button>' : '<button class="snd" data-rem="' + a.id + '">' + ic('whatsapp-logo', 17) + '<span>Enviar<br>recordatorio</span></button>')
      + '</div>';
  }
  return '<div class="scroll pb-nav">' + ownerHead() + '<div class="pad">'
    + pageTitle('Recordatorios', 'Citas de mañana,<br>' + longDate(T))
    + '<div class="prog">' + ring + '<div><div class="a">' + sent + ' de ' + list.length + ' enviados</div><div class="b">Cada botón abre tu <i>WhatsApp</i> con el mensaje ya escrito, con su liga para cambiar o cancelar.</div></div></div>'
    + '<div class="sec"><h3>Por enviar</h3><span class="m2">' + pend.length + ' pendiente' + (pend.length === 1 ? '' : 's') + '</span></div>'
    + (pend.map(row).join('') || '<div class="empty">Ya enviaste todos los recordatorios.</div>')
    + (done.length ? '<div class="sec" style="margin-top:14px"><h3>Ya enviados</h3></div>' + done.map(row).join('') : '')
    + '</div></div>';
};

SCREENS.mensaje = function () {
  var m = ui.msg || {};
  var name = m.name || '', phone = m.phone || '';
  var ini = m.ini || initials(name);
  var text = m.text || '';
  var html = esc(text).replace(/\n/g, '<br>');
  var appt = m.apptId ? findAppt(m.apptId) : null;
  var U = esc(DEMO_URL);
  if (appt) html = html.split(esc(citaUrl(appt))).join('\u0001');
  html = html.split(U).join('<span class="lnk">' + U + '</span>');
  if (appt) html = html.split('\u0001').join('<button class="lnk" data-cita="' + appt.id + '">' + esc(citaUrl(appt)) + '</button>');
  var wa = 'https://wa.me/?text=' + encodeURIComponent(text);
  var hist = m.kind === 'return'
    ? '<div class="bub in">' + esc(B.thanks) + '<span class="hr">Hace ' + weeksAgo((clientById(m.cid) || { hist: [[21]] }).hist[0][0]) + ' sem</span></div><div class="bub out">¡Con gusto, ' + esc(firstName(name)) + '! Aquí te esperamos.<span class="hr">' + ic('checks', 14, '#3E7CA8') + '</span></div>'
    : '<div class="bub in">Buenas, ¿tendrán lugar para mañana?<span class="hr">10:12 a.m.</span></div>'
      + '<div class="bub out">¡Claro, ' + esc(firstName(name)) + '! Te apartamos tu lugar para ' + esc(m.svcName || 'tu servicio') + ' con ' + esc(m.barberName || 'nosotros') + '.<span class="hr">10:15 a.m. ' + ic('checks', 14, '#3E7CA8') + '</span></div>'
      + '<div class="bub in">Perfecto, ahí nos vemos<span class="hr">10:16 a.m.</span></div>';
  return '<div class="mh"><button class="back" data-back aria-label="Atrás" style="width:36px;height:36px">' + ic('arrow-left', 18) + '</button>'
    + '<div class="av" style="width:40px;height:40px;background:var(--ink);color:#FFFFFF;font-size:14px">' + esc(ini) + '</div>'
    + '<div class="who"><div class="n">' + esc(name) + '</div><div class="s">' + (B.fem ? 'Clienta' : 'Cliente') + ' · +52 ' + esc(phone) + '</div></div>' + ic('whatsapp-logo', 24, 'var(--ink)') + '</div>'
    + '<div class="scroll pb-nav"><div class="sim"><span>Así se ve el mensaje en tu <i>WhatsApp</i></span></div>'
    + '<div class="chat">' + hist + '</div>'
    + '<div class="draft-lbl">' + (m.kind === 'return' ? 'Mensaje para que regrese' : 'Recordatorio listo para enviar') + '</div>'
    + '<div class="chat" style="padding-top:2px"><div class="bub out draft">' + html + '<span class="hr">Borrador</span></div></div>'
    + (appt ? '<div class="msg-tip">' + ic('hand-tap', 15) + '<span>Toca la liga para ver lo que ve ' + (B.fem ? 'la clienta' : 'el cliente') + '.</span></div>' : '')
    + '<div class="msg-acts"><a class="btn green" id="waopen" href="' + wa + '" target="_blank" rel="noopener">' + ic('whatsapp-logo', 20) + 'Abrir en mi <i>WhatsApp</i></a>'
    + '<div class="msg-note">' + ic('device-mobile', 15) + '<span>Se abre tu propio <i>WhatsApp</i> con el mensaje escrito. Tú eliges a quién enviarlo.</span></div>'
    + '<button class="btn outline sm" data-back>Volver</button></div></div>';
};

function dueClients() {
  return allClients().filter(isDue).sort(function (a, b) { return (b.hist[0][0] - b.freq * 7) - (a.hist[0][0] - a.freq * 7); });
}
function retLink(c) { return 'https://wa.me/?text=' + encodeURIComponent(returnMsg(c)); }
SCREENS.clientes = function () {
  var due = dueClients();
  var seg = '<div class="segm"><button data-cliseg="todos" class="' + (ui.cliSeg !== 'toca' ? 'on' : '') + '">Todos</button><button data-cliseg="toca" class="' + (ui.cliSeg === 'toca' ? 'on' : '') + '">' + B.dueTitle + '<span class="cnt">' + due.length + '</span></button></div>';
  var body;
  if (ui.cliSeg === 'toca') {
    var sentN = Object.keys(store.sentRet).length;
    body = '<div class="recov"><div><div class="kl">Recuperados este mes</div><div class="v">7 <small>' + (B.fem ? 'clientas' : 'clientes') + '</small></div><div class="s">Regresaron después de un recordatorio</div></div><div class="rv"><div class="kl">Avisos de hoy</div><div class="v">' + sentN + '</div></div></div>'
      + '<div class="sub" style="margin:14px 0 4px">Suelen venir cada cierto tiempo y ya se pasaron. Un mensaje a tiempo y regresan.</div>'
      + (due.map(function (c) {
        var sent = store.sentRet[c.id];
        return '<div class="due-r"><button class="di" data-client="' + c.id + '"><div class="av" style="width:42px;height:42px;background:var(--ink);color:#fff;font-size:14px">' + esc(c.ini) + '</div><div class="i"><div class="n">' + esc(c.name) + '</div><div class="s">Hace ' + weeksAgo(c.hist[0][0]) + ' semanas · suele venir cada ' + c.freq + '</div></div></button>'
          + '<a class="rbtn' + (sent ? ' done' : '') + '" data-retsend="' + c.id + '" href="' + retLink(c) + '" target="_blank" rel="noopener">' + ic(sent ? 'checks' : 'whatsapp-logo', 17) + '<span>' + (sent ? 'Enviado' : 'Mandar recordatorio') + '</span></a></div>';
      }).join('') || '<div class="empty">Nadie está atrasado. ¡Bien!</div>');
  } else {
    var q = ui.clientQuery.toLowerCase();
    var list = allClients().filter(function (c) { return !q || c.name.toLowerCase().indexOf(q) >= 0; });
    var newClients = store.bookings.filter(function (b) { return !clientByName(b.client) && (!q || b.client.toLowerCase().indexOf(q) >= 0); });
    var seen = {};
    var nrows = newClients.filter(function (b) { if (seen[b.client]) return false; seen[b.client] = 1; return true; }).map(function (b) {
      return '<button class="cl" data-newclient="' + b.id + '"><div class="av" style="width:44px;height:44px;background:var(--ink);color:#fff;font-size:15px">' + esc(initials(b.client)) + '</div><div class="i"><div class="n">' + esc(b.client) + '<span class="pill-new">' + (B.fem ? 'Nueva' : 'Nuevo') + '</span></div><div class="s">Agendó en línea · ' + shortDate(b.date) + ', ' + t12p(b.time) + '</div></div>' + ic('caret-right', 16, 'var(--muted2)') + '</button>';
    }).join('');
    var rows = list.slice().reverse().sort(function (a, b) { return (b.walkin ? 1 : 0) - (a.walkin ? 1 : 0); }).map(function (c) {
      var sub = c.walkin ? 'Llegó sin cita hoy · 1 visita' : 'Última visita hace ' + weeksAgo(c.hist[0][0]) + ' sem · ' + c.visits + ' visitas';
      return '<button class="cl" data-client="' + c.id + '"><div class="av" style="width:44px;height:44px;background:var(--ink);color:#FFFFFF;font-size:15px">' + esc(c.ini) + '</div><div class="i"><div class="n">' + esc(c.name) + (c.walkin ? '<span class="pill-new">' + (B.fem ? 'Nueva' : 'Nuevo') + '</span>' : isDue(c) ? '<span class="due">Ya le toca</span>' : '') + '</div><div class="s">' + sub + '</div></div>' + ic('caret-right', 16, 'var(--muted2)') + '</button>';
    }).join('');
    body = '<label class="search">' + ic('magnifying-glass', 18) + '<input id="cq" placeholder="Buscar" value="' + esc(ui.clientQuery) + '"></label><div style="margin-top:6px">' + nrows + rows + '</div>';
  }
  var total = allClients().length + store.bookings.filter(function (b) { return !clientByName(b.client); }).length;
  return '<div class="scroll pb-nav">' + ownerHead() + '<div class="pad">'
    + pageTitle(B.fem ? 'Clientas' : 'Clientes', total + (B.fem ? ' clientas' : ' clientes')) + seg + body + '</div></div>';
};

SCREENS.ficha = function () {
  var c = ui.clientId === 'nuevo' ? null : clientById(ui.clientId);
  var head = ownerHead(B.fem ? 'Ficha de clienta' : 'Ficha de cliente');
  if (!c) {
    var nb = findAppt(ui.newClientBooking);
    if (!nb) { ui.stack = ['clientes']; return SCREENS.clientes(); }
    var s0 = svc(nb.service);
    return '<div class="scroll pb-nav">' + head + '<div class="pad">'
      + '<div class="prof" style="margin-top:16px"><div class="av" style="width:62px;height:62px;background:var(--ink);color:#fff;font-size:21px">' + esc(initials(nb.client)) + '</div><div><div class="n">' + esc(nb.client) + '</div><div class="s">' + ic('whatsapp-logo', 15, 'var(--ink)') + '+52 ' + esc(nb.phone) + '</div><div class="tags"><span class="g">' + (B.fem ? 'Clienta nueva' : 'Cliente nuevo') + '</span><span>Agendó en línea</span></div></div></div>'
      + '<div class="sec"><h3>' + B.notesTitle + '</h3></div><div class="notes"><div class="h"><span>Cómo le gusta</span>' + ic('note-pencil', 16) + '</div>' + (nb.notes ? '<ul><li>' + esc(nb.notes) + '</li></ul>' : '<div style="font-size:13.5px;color:var(--muted);margin-top:8px">Todavía no hay notas. Se agregan después de su primera visita.</div>') + '</div>'
      + '<div class="sec"><h3>Historial de visitas</h3></div><div class="hist"><div class="h next"><div class="d"><b>' + dt(nb.date).getDate() + ' ' + MONS[dt(nb.date).getMonth()] + '</b>' + dt(nb.date).getFullYear() + '</div><div class="s">' + svcName(s0) + ' <span class="pill-new">' + (nb.status === 'cancelada' ? 'Cancelada' : 'Próxima') + '</span><small>' + esc(barber(nb.barber).name) + ' · ' + t12p(nb.time) + '</small></div><div class="p">' + money(nb.price) + '</div></div></div>'
      + '</div></div>';
  }
  var upcoming = allAppts().filter(function (b) { return b.client === c.name && b.date >= TODAY && live(b) && !b.walkin; });
  var hist = upcoming.map(function (b) {
    return '<div class="h next"><div class="d"><b>' + dt(b.date).getDate() + ' ' + MONS[dt(b.date).getMonth()] + '</b>' + dt(b.date).getFullYear() + '</div><div class="s">' + svcName(svc(b.service)) + ' <span class="pill-new">Próxima</span><small>' + esc(barber(b.barber).name) + ' · ' + t12p(b.time) + '</small></div><div class="p">' + money(b.price) + '</div></div>';
  }).join('') + c.hist.map(function (h) {
    var hd = dt(addDays(TODAY, -h[0])), s = svc(h[1]);
    return '<div class="h"><div class="d"><b>' + hd.getDate() + ' ' + MONS[hd.getMonth()] + '</b>' + hd.getFullYear() + '</div><div class="s">' + svcName(s) + '<small>' + esc(barber(h[2]).name) + '</small></div><div class="p">' + money(s.price) + '</div></div>';
  }).join('');
  var lastD = dt(addDays(TODAY, -c.hist[0][0]));
  var due = isDue(c);
  return '<div class="scroll pb-nav">' + head + '<div class="pad">'
    + '<div class="prof" style="margin-top:16px"><div class="av" style="width:62px;height:62px;background:var(--ink);color:#FFFFFF;font-size:21px">' + esc(c.ini) + '</div><div><div class="n">' + esc(c.name) + '</div><div class="s">' + ic('whatsapp-logo', 15, 'var(--ink)') + '+52 ' + esc(c.phone) + '</div><div class="tags">' + (c.walkin ? '<span class="g">' + (B.fem ? 'Clienta nueva' : 'Cliente nuevo') + '</span><span>Llegó sin cita</span>' : '<span class="g">' + (B.fem ? 'Clienta frecuente' : 'Cliente frecuente') + '</span><span>Desde ' + c.since + '</span>') + '</div></div></div>'
    + '<div class="kpis"><div class="k"><div class="a">Última visita</div><div class="v">' + (c.hist[0][0] === 0 ? 'Hoy' : lastD.getDate() + ' ' + MONS[lastD.getMonth()]) + '</div></div><div class="k"><div class="a">Visitas</div><div class="v">' + c.visits + '</div></div><div class="k"><div class="a">Cada</div><div class="v">' + c.freq + ' <small>semanas</small></div></div></div>'
    + (due ? '<div class="duebox"><div class="t">' + ic('clock-counter-clockwise', 20, 'var(--on-ink2)') + B.dueOne + '</div><div class="d">Pasaron ' + weeksAgo(c.hist[0][0]) + ' semanas desde su última visita y suele venir cada ' + c.freq + '. Mándale un mensaje para que regrese.</div><div class="bs"><button class="b1" data-return="' + c.id + '">' + ic('whatsapp-logo', 17) + 'Ver mensaje</button><a class="b2" data-retsend="' + c.id + '" href="' + retLink(c) + '" target="_blank" rel="noopener">' + ic('paper-plane-right', 17) + 'Mandar ya</a></div></div>' : '')
    + '<div class="sec"><h3>' + B.notesTitle + '</h3></div>'
    + '<div class="notes"><div class="h"><span>Cómo le gusta</span>' + ic('note-pencil', 16) + '</div>' + (c.notes.length ? '<ul>' + c.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' : '<div style="font-size:13.5px;color:var(--muted);margin-top:8px">Todavía no hay notas. Agrégalas después de la visita.</div>') + '</div>'
    + '<div class="sec" style="margin-bottom:2px"><h3>Historial de visitas</h3><span class="m2">' + c.visits + ' en total</span></div>'
    + '<div class="hist">' + hist + '</div></div></div>';
};

SCREENS.mipagina = function () {
  var n = store.bookings.length;
  function rowL(attr, icon, t, s) { return '<button class="setr" ' + attr + '><span class="si">' + ic(icon, 20) + '</span><span class="tx"><b>' + t + '</b><small>' + s + '</small></span>' + ic('caret-right', 16, 'var(--muted2)') + '</button>'; }
  var blocksN = store.blocks.length;
  return '<div class="scroll pb-nav">' + ownerHead() + '<div class="pad">'
    + pageTitle('Mi negocio', 'Tu página<br>con tu marca')
    + '<div class="mp"><div class="img"></div><div class="b"><div class="n">' + esc(B.full) + '</div><div class="u">Liga para agendar · se comparte por <i>WhatsApp</i>, Instagram o Google</div></div></div>'
    + '<div class="stats" style="grid-template-columns:1fr 1fr"><div class="st dark"><div class="k">Citas en línea</div><div class="v">' + n + '</div><div class="s">en este demo</div></div><div class="st"><div class="k">Servicios</div><div class="v">' + store.services.length + '</div><div class="s">publicados</div></div></div>'
    + '<div class="setl">'
    + rowL('data-go="servicios"', 'tag', 'Servicios y precios', store.services.length + ' servicios · cambia precio, duración o agrega nuevos')
    + rowL('data-go="horas"', 'clock', 'Horario del negocio', 'Lun a sáb ' + t12(store.hours.wk.o) + ' a ' + t12p(store.hours.wk.c) + (store.hours.sun.off ? ' · domingo cerrado' : ''))
    + rowL('data-go="bloqueos"', 'lock', 'Bloqueos y descansos', blocksN + (blocksN === 1 ? ' activo' : ' activos') + ' · comida, horas o días libres')
    + (canSwitch() ? rowL('data-brands', 'swatches', 'Ver con otra marca', 'Prueba el sistema con otro estilo de negocio') : '')
    + '</div>'
    + '<div style="margin-top:16px;display:flex;flex-direction:column;gap:10px"><button class="btn dark" data-mode-go="cliente">' + ic('eye', 19) + 'Ver la página como cliente</button><button class="btn outline" data-reset>' + ic('arrow-counter-clockwise', 19) + 'Reiniciar demo</button></div>'
    + '<div class="home-tag" style="color:var(--muted);margin-top:16px">Demo · datos de ejemplo</div>'
    + '</div></div>';
};

SCREENS.servicios = function () {
  var rows = store.services.map(function (s) {
    return '<button class="row" data-editsvc="' + s.id + '"><div class="ibox">' + ic(s.icon, 22) + '</div><div class="t"><div class="n">' + svcName(s) + '</div><div class="d">' + ic('clock', 13) + durTxt(s.dur) + (s.note ? ' · ' + esc(s.note) : '') + '</div></div><div class="p">' + money(s.price) + '</div>' + ic('pencil-simple', 18, 'var(--muted)') + '</button>';
  }).join('');
  return '<div class="scroll pb-nav">' + ownerHead('Mi negocio') + '<div class="pad">'
    + pageTitle('Servicios y precios', 'Lo que ofreces')
    + '<div class="sub" style="margin-top:6px">Lo que cambies aquí se ve al momento en tu página de citas.</div>'
    + '<div class="list">' + rows + '</div>'
    + '<button class="btn outline" style="margin-top:12px" data-editsvc="new">' + ic('plus', 18) + 'Agregar servicio</button>'
    + '<button class="btn dark" style="margin-top:10px" data-mode-go="cliente">' + ic('eye', 19) + 'Ver cómo se ve</button>'
    + '</div></div>';
};

var DURS = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 75, 90, 105, 120];
SCREENS.svcedit = function () {
  var isNew = ui.editSvc === 'new';
  var s = isNew ? { name: '', price: '', dur: 45, note: '' } : svc(ui.editSvc);
  var opts = DURS.map(function (d) { return '<option value="' + d + '"' + (d === s.dur ? ' selected' : '') + '>' + durTxt(d) + '</option>'; }).join('');
  return '<div class="scroll pb-nav">' + ownerHead('Servicios y precios') + '<div class="pad">'
    + pageTitle(isNew ? 'Nuevo servicio' : 'Editar servicio', isNew ? 'Agrega un<br>servicio' : svcName(s))
    + '<div class="form">'
    + '<div class="f"><label for="sv-name">Nombre</label><div class="inp"><input id="sv-name" value="' + esc(s.name) + '" maxlength="34" placeholder="Ej. Corte con diseño"></div></div>'
    + '<div class="f2"><div class="f"><label for="sv-price">Precio</label><div class="inp"><span class="pre">$</span><input id="sv-price" type="number" inputmode="numeric" min="0" step="10" value="' + esc(s.price) + '" placeholder="200"></div></div>'
    + '<div class="f"><label for="sv-dur">Duración</label><div class="inp sel"><select id="sv-dur">' + opts + '</select>' + ic('caret-down', 15) + '</div></div></div>'
    + '<div class="f"><label for="sv-note">Nota <span style="font-weight:400;color:var(--muted)">(opcional)</span></label><div class="inp"><input id="sv-note" value="' + esc(s.note) + '" maxlength="28" placeholder="Ej. incluye lavado"></div></div>'
    + '</div><div class="err" id="err" hidden></div>'
    + '<div style="margin-top:18px;display:flex;flex-direction:column;gap:10px"><button class="btn primary" data-savesvc>' + ic('check', 19) + (isNew ? 'Agregar servicio' : 'Guardar cambios') + '</button>'
    + (isNew ? '' : '<button class="btn outline danger" data-delsvc>' + ic('trash', 18) + 'Quitar servicio</button>') + '</div>'
    + '</div></div>';
};

function timeOpts(sel, from, to) {
  var r = '';
  for (var m = from; m <= to; m += 30) { var t = hhmm(m); r += '<option value="' + t + '"' + (t === sel ? ' selected' : '') + '>' + t12p(t) + '</option>'; }
  return r;
}
function selT(id, v, from, to) { return '<div class="inp sel"><select id="' + id + '">' + timeOpts(v, from, to) + '</select>' + ic('caret-down', 15) + '</div>'; }
SCREENS.horas = function () {
  var h = store.hours;
  return '<div class="scroll pb-nav">' + ownerHead('Mi negocio') + '<div class="pad">'
    + pageTitle('Horario del negocio', 'Cuándo<br>atiendes')
    + '<div class="sub" style="margin-top:6px">Tus clientes solo ven horarios dentro de este horario.</div>'
    + '<div class="hcard"><div class="hh">Lunes a sábado</div><div class="f2"><div class="f"><label for="h-wo">Abre</label>' + selT('h-wo', h.wk.o, 6 * 60, 14 * 60) + '</div><div class="f"><label for="h-wc">Cierra</label>' + selT('h-wc', h.wk.c, 12 * 60, 23 * 60) + '</div></div></div>'
    + '<div class="hcard"><div class="hh">Domingo<label class="tg"><input type="checkbox" id="h-soff"' + (h.sun.off ? '' : ' checked') + '><span></span><em>' + (h.sun.off ? 'Cerrado' : 'Abierto') + '</em></label></div>'
    + '<div class="f2' + (h.sun.off ? ' dim' : '') + '" id="h-sunrow"><div class="f"><label for="h-so">Abre</label>' + selT('h-so', h.sun.o, 6 * 60, 14 * 60) + '</div><div class="f"><label for="h-sc">Cierra</label>' + selT('h-sc', h.sun.c, 12 * 60, 23 * 60) + '</div></div></div>'
    + '<div class="err" id="err" hidden></div>'
    + '<div style="margin-top:18px"><button class="btn primary" data-savehours>' + ic('check', 19) + 'Guardar horario</button></div>'
    + '</div></div>';
};

function blkState() { if (!ui.blk) ui.blk = { who: 'lm', kind: 'horas', date: addDays(TODAY, 1), from: '16:00', to: '17:00' }; return ui.blk; }
SCREENS.bloqueos = function () {
  var k = blkState();
  var list = store.blocks.slice().sort(function (a, b) { return (a.kind === 'comida' ? '0' : a.date || '') < (b.kind === 'comida' ? '0' : b.date || '') ? -1 : 1; }).map(function (x) {
    var when = x.kind === 'comida' ? 'Todos los días · ' + rangeTxt(x.from, x.to) : x.kind === 'dia' ? cap(shortDate(x.date)) + ' · todo el día' : cap(shortDate(x.date)) + ' · ' + rangeTxt(x.from, x.to);
    return '<div class="bk"><span class="bi">' + ic(x.kind === 'comida' ? 'coffee' : x.kind === 'dia' ? 'calendar-x' : 'lock', 19) + '</span><div class="tx"><b>' + blockLabel(x) + ' · ' + esc(whoLabel(x.who)) + '</b><small>' + when + '</small></div><button class="bx" data-delblk="' + x.id + '" aria-label="Quitar bloqueo">' + ic('x', 16) + '</button></div>';
  }).join('');
  var who = [['all', 'Todos']].concat(REAL_BARBERS.map(function (id) { return [id, barber(id).short]; })).map(function (x) { return '<button class="chip' + (k.who === x[0] ? ' on' : '') + '" data-bwho="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('');
  var kinds = [['horas', 'Unas horas'], ['comida', 'Comida diaria'], ['dia', 'Día libre']].map(function (x) { return '<button class="chip' + (k.kind === x[0] ? ' on' : '') + '" data-bkind="' + x[0] + '">' + x[1] + '</button>'; }).join('');
  var days = dayList().map(function (ds) { var x = dt(ds); return '<button class="day' + (k.date === ds ? ' sel' : '') + '" data-bdate="' + ds + '"><span class="w">' + DOW[x.getDay()] + '</span><span class="d">' + x.getDate() + '</span></button>'; }).join('');
  return '<div class="scroll pb-nav">' + ownerHead('Agenda') + '<div class="pad">'
    + pageTitle('Bloqueos y descansos', 'Horas que no<br>se pueden agendar')
    + '<div class="sec"><h3>Activos</h3><span class="m2">' + store.blocks.length + '</span></div>'
    + (list || '<div class="empty">Sin bloqueos. Todos los horarios están abiertos.</div>')
    + '<div class="nb"><div class="nbh">' + ic('plus-circle', 19) + 'Nuevo bloqueo</div>'
    + '<div class="lb">¿Para quién?</div><div class="chips">' + who + '</div>'
    + '<div class="lb">¿Qué tipo?</div><div class="chips">' + kinds + '</div>'
    + (k.kind !== 'comida' ? '<div class="lb">¿Qué día?</div><div class="days sm">' + days + '</div>' : '')
    + (k.kind !== 'dia' ? '<div class="f2" style="margin-top:12px"><div class="f"><label for="b-from">Desde</label>' + selT('b-from', k.from, 8 * 60, 22 * 60) + '</div><div class="f"><label for="b-to">Hasta</label>' + selT('b-to', k.to, 8 * 60 + 30, 22 * 60 + 30) + '</div></div>' : '')
    + '<div class="err" id="err" hidden></div>'
    + '<button class="btn primary" style="margin-top:14px" data-saveblk>' + ic('lock', 18) + 'Guardar bloqueo</button>'
    + '<div class="helper">' + ic('info', 15) + '<span>Esas horas dejan de aparecer en tu página. Las citas que ya tenías no se mueven.</span></div></div>'
    + '</div></div>';
};

// ---------- Acciones ----------
function toast(msg) {
  var t = document.getElementById('toast');
  t.innerHTML = msg; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, 2600);
}
function rerender() { var sc = current && current.querySelector('.scroll'), y = sc ? sc.scrollTop : 0; render(null); var n = current.querySelector('.scroll'); if (n) n.scrollTop = y; }
function showErr(msg) { var e = current.querySelector('#err'); if (e) { e.hidden = false; e.textContent = msg; e.scrollIntoView({ block: 'center', behavior: 'smooth' }); } else toast(esc(msg)); }

function confirmBooking() {
  var d = store.draft, s = svc(d.service), b = assignedBarber();
  if (store.resched) {
    var a = findAppt(store.resched);
    if (!a) { store.resched = null; return; }
    if (!d.time || !isFree(d.date, b, d.time, a.dur, { ignore: a.id })) { toast('Ese horario ya se ocupó, elige otro.'); ui.stack = ['tucita', 'horario']; render('back'); return; }
    a.prev = { date: a.date, time: a.time, barber: a.barber };
    a.date = d.date; a.time = d.time; a.barber = b; a.status = 'reagendada'; a.rem = false; a.confirmed = false;
    store.events.push({ type: 'cambio', id: a.id, date: a.date });
    store.unseen++; store.resched = null; store.lastBooking = a.id; store.lastAction = 'cambio'; store.backToConf = true;
    save(); ui.stack = ['confirmacion']; render('fwd'); return;
  }
  var nameEl = document.getElementById('f-name'), phoneEl = document.getElementById('f-phone'), notesEl = document.getElementById('f-notes');
  if (nameEl) { d.name = nameEl.value; d.phone = phoneEl.value; d.notes = notesEl.value; }
  if (!d.name.trim()) { showErr('Escribe tu nombre para apartar la cita.'); return; }
  if (digits(d.phone).length !== 10) { showErr('Revisa tu número de WhatsApp: deben ser 10 dígitos.'); return; }
  if (!d.time || !isFree(d.date, b, d.time, s.dur)) { toast('Ese horario ya se ocupó, elige otro.'); ui.stack = ['home', 'servicio', 'horario']; render('back'); return; }
  var bk = { id: 'b' + Date.now().toString(36), date: d.date, time: d.time, barber: b, client: d.name.trim(), phone: d.phone.trim(), notes: d.notes.trim(), service: s.id, price: s.price, dur: s.dur, isNew: true };
  store.bookings.push(bk);
  store.events.push({ type: 'nueva', id: bk.id, date: bk.date });
  store.lastBooking = bk.id; store.lastAction = 'nueva'; store.unseen++; store.backToConf = true;
  save();
  go('confirmacion');
}

function downloadIcs() {
  var bk = findAppt(store.lastBooking);
  if (!bk) return;
  var s = svc(bk.service);
  var start = bk.date.replace(/-/g, '') + 'T' + bk.time.replace(':', '') + '00';
  var end = bk.date.replace(/-/g, '') + 'T' + hhmm(mins(bk.time) + bk.dur).replace(':', '') + '00';
  var txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Agenda demo//ES', 'BEGIN:VEVENT', 'UID:' + bk.id + '@demo', 'DTSTART:' + start, 'DTEND:' + end, 'SUMMARY:' + plainName(s) + ' en ' + B.full, 'LOCATION:' + B.address.replace(/,/g, '\\,'), 'DESCRIPTION:Cita con ' + barber(bk.barber).name, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' }));
  a.download = 'mi-cita.ics';
  document.body.appendChild(a); a.click(); a.remove();
  toast('Descargamos tu cita para el calendario');
}

// Hojas (modales)
function openSheet(html) { var bg = document.getElementById('sheetbg'); bg.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>'; bg.hidden = false; }
function closeSheet() { document.getElementById('sheetbg').hidden = true; }
function askReset() {
  openSheet('<h3>¿Reiniciar el demo?</h3><p>Se borran las citas, cambios y ajustes que hiciste. Todo vuelve a los datos de ejemplo de ' + esc(BRANDS[ENTRY].full) + '.</p><div class="bs"><button class="btn primary" data-reset-yes>Sí, reiniciar</button><button class="btn outline" data-sheet-no>Cancelar</button></div>');
}
function brandSheet() {
  var rows = SWITCH.map(function (id) {
    var br = BRANDS[id], t = br.theme, on = id === B.id;
    return '<button class="brow' + (on ? ' on' : '') + '" data-brand="' + id + '"><span class="bimg" style="background-image:url(&quot;' + BASE + br.hero + '&quot;)"></span><span class="tx"><b>' + esc(br.label) + '</b><small>' + br.kind + '</small><span class="sws"><i style="background:' + t.ink + '"></i><i style="background:' + t.acc + '"></i><i style="background:' + t.soft + '"></i></span></span><span class="rd">' + (on ? ic('check', 13) : '') + '</span></button>';
  }).join('');
  openSheet('<h3>Ver con otra marca</h3><p>Cambia nombre, colores, foto, servicios y precios. Cada marca guarda sus propias citas de ejemplo.</p><div class="blist">' + rows + '</div><div class="bs"><button class="btn outline" data-sheet-no>Cerrar</button></div>');
}
function setBrand(id) {
  closeSheet();
  if (id === B.id) return;
  var owner = ui.mode === 'dueno';
  save();
  store = loadSaved(id) || fresh(id); SERVICES = store.services; applyTheme(); save();
  ui = freshUi();
  if (owner) { ui.stack = ['mipagina']; ui.ownerTab = 'mipagina'; }
  render('fade');
  toast('Ahora lo ves como ' + esc(B.label));
}
function doReset() {
  closeSheet();
  try { SWITCH.concat([ENTRY, store.brand]).forEach(function (id) { localStorage.removeItem(keyFor(id)); }); } catch (e) {}
  store = fresh(ENTRY); SERVICES = store.services; save(); applyTheme();
  ui = freshUi();
  render('fade');
  toast('Demo reiniciado');
}
function openReminder(id) {
  var a = findAppt(id);
  if (!a) return;
  var c = clientByName(a.client);
  ui.msg = { from: 'recordatorios', kind: 'reminder', apptId: a.id, name: a.client, phone: a.phone || (c ? c.phone : '222 000 0000'), text: reminderMsg(a), svcName: plainName(svc(a.service)).toLowerCase(), barberName: barber(a.barber).name };
  go('mensaje');
}
function openCita(id) {
  ui.citaId = id; store.resched = null;
  ui.stack = ui.mode === 'cliente' ? ui.stack.concat(['tucita']) : ['tucita'];
  render(ui.mode === 'cliente' ? 'fwd' : 'fade');
}
function cancelSheet(id) {
  var a = findAppt(id); if (!a) return;
  openSheet('<h3>¿Cancelar tu cita?</h3><p>Se libera tu horario del <b>' + shortDate(a.date) + ' ' + aLas(a.time) + '</b> para alguien más. Si quieres, después puedes agendar otra.</p><div class="bs"><button class="btn primary danger" data-cancel-yes="' + a.id + '">Sí, cancelar mi cita</button><button class="btn outline" data-sheet-no>No, conservarla</button></div>');
}
function doCancel(id) {
  closeSheet();
  var a = findAppt(id); if (!a || !canChange(a)) return;
  a.status = 'cancelada'; a.cancelledAt = Date.now();
  store.events.push({ type: 'cancelada', id: a.id, date: a.date });
  store.unseen++; save(); rerender();
  toast('Cancelamos tu cita. El horario quedó libre.');
}
function startResched(id) {
  var a = findAppt(id); if (!a || !canChange(a)) return;
  store.resched = a.id;
  store.draft = { service: a.service, barber: a.barber, date: a.date, time: null, name: a.client, phone: a.phone || '', notes: a.notes || '' };
  save(); go('horario');
}
function saveWalkin() {
  var w = wiState(), s = svc(w.service), p = wiPick(w.who, s.dur);
  if (!p) { toast('Hoy ya no hay espacio con esa persona.'); return; }
  var name = (w.name || '').trim(), ph = (w.phone || '').trim();
  if (ph && digits(ph).length !== 10) { showErr('El WhatsApp debe tener 10 dígitos (o déjalo vacío).'); return; }
  var a = { id: 'w' + Date.now().toString(36), date: TODAY, time: hhmm(p.t), barber: p.b, client: name || (B.fem ? 'Clienta sin cita' : 'Cliente sin cita'), phone: ph, service: s.id, price: s.price, dur: s.dur, walkin: true };
  store.bookings.push(a);
  if (name && ph && !clientByName(name)) {
    store.extraClients.push({ id: 'n' + Date.now().toString(36), name: name, ini: initials(name), phone: ph, freq: 4, visits: 1, since: String(dt(TODAY).getFullYear()), hist: [[0, s.id, p.b]], notes: [], walkin: true });
  }
  ui.wi = null; ui.flash = a.id; ui.agendaDate = TODAY; ui.agendaFilter = 'all';
  save();
  ui.stack = ['agenda']; render('back');
  toast('Anotado: ' + t12p(a.time) + ' con ' + esc(barber(a.barber).short));
}
function saveSvc() {
  var name = current.querySelector('#sv-name').value.trim(), price = Math.round(+current.querySelector('#sv-price').value), dur = +current.querySelector('#sv-dur').value, note = current.querySelector('#sv-note').value.trim();
  if (!name) { showErr('Ponle nombre al servicio.'); return; }
  if (!(price > 0)) { showErr('Escribe un precio mayor a $0.'); return; }
  if (ui.editSvc === 'new') store.services.push({ id: 'u' + Date.now().toString(36), name: name, price: price, dur: dur, note: note, icon: 'sparkle' });
  else { var s = svc(ui.editSvc); s.name = name; s.price = price; s.dur = dur; s.note = note; }
  save(); toast(ui.editSvc === 'new' ? 'Servicio agregado' : 'Cambios guardados'); back();
}
function delSvcSheet() {
  if (store.services.length <= 1) { toast('Necesitas al menos un servicio.'); return; }
  var s = svc(ui.editSvc);
  openSheet('<h3>¿Quitar «' + svcName(s) + '»?</h3><p>Deja de aparecer en tu página. Las citas que ya tenías con este servicio se respetan.</p><div class="bs"><button class="btn primary danger" data-delsvc-yes>Sí, quitarlo</button><button class="btn outline" data-sheet-no>Cancelar</button></div>');
}
function doDelSvc() {
  closeSheet();
  var i = store.services.findIndex(function (x) { return x.id === ui.editSvc; });
  if (i < 0) return;
  store.removed.push(store.services[i]); store.services.splice(i, 1);
  if (store.draft.service === ui.editSvc) store.draft.service = store.services[0].id;
  save(); toast('Servicio quitado'); back();
}
function saveHours() {
  var q = function (id) { return current.querySelector('#' + id); };
  var wo = q('h-wo').value, wc = q('h-wc').value, so = q('h-so').value, sc = q('h-sc').value, open = q('h-soff').checked;
  if (mins(wc) - mins(wo) < 120) { showErr('Entre semana, el horario debe durar al menos 2 horas.'); return; }
  if (open && mins(sc) - mins(so) < 120) { showErr('El domingo debe durar al menos 2 horas (o márcalo como cerrado).'); return; }
  store.hours = { wk: { o: wo, c: wc }, sun: { o: so, c: sc, off: !open } };
  normalizeDraft(); save(); toast('Horario guardado. Tu página ya lo muestra.'); back();
}
function saveBlock() {
  var k = blkState();
  var f = current.querySelector('#b-from'), t = current.querySelector('#b-to');
  if (f) k.from = f.value; if (t) k.to = t.value;
  if (k.kind !== 'dia' && mins(k.to) <= mins(k.from)) { showErr('La hora final debe ser después de la inicial.'); return; }
  var nb = { id: 'k' + Date.now().toString(36), who: k.who, kind: k.kind };
  if (k.kind !== 'comida') nb.date = k.date;
  if (k.kind !== 'dia') { nb.from = k.from; nb.to = k.to; }
  store.blocks.push(nb);
  normalizeDraft(); save(); rerender();
  toast('Listo, ese horario ya no se puede agendar.');
}
function normalizeDraft() {
  var days = dayList(), d = store.draft;
  if (!store.services.some(function (s) { return s.id === d.service; })) d.service = store.services[0].id;
  var s = svc(d.service);
  if (days.indexOf(d.date) < 0) { d.date = addDays(TODAY, 1); d.time = null; }
  if (!d.time || !slotState(d.date, d.barber, d.time, s.dur, store.resched).free) {
    var pref = ['17:30', '16:45', '12:15', '11:30', '13:00', '10:45', '10:00'], pick = null;
    var free = slotsFor(d.date).filter(function (t) { return slotState(d.date, d.barber, t, s.dur, store.resched).free; });
    for (var i = 0; i < pref.length && !pick; i++) if (free.indexOf(pref[i]) >= 0) pick = pref[i];
    d.time = store.resched ? null : (pick || free[0] || null);
  }
}

function bind(el, name) {
  el.addEventListener('click', function (e) {
    var t = e.target.closest('button, a, [data-go]');
    if (!t || !el.contains(t)) return;
    var ds = t.dataset;
    if (t.hasAttribute('data-back')) { if (!back()) { ui.stack = [ui.mode === 'dueno' ? 'agenda' : 'home']; render('back'); } return; }
    if (ds.go) {
      if (ds.svc) store.draft.service = ds.svc;
      if (ds.go === 'servicio' && name === 'home') store.resched = null;
      if (ds.go === 'horario' || ds.go === 'datos') normalizeDraft();
      go(ds.go); return;
    }
    if (ds.svc) {
      store.draft.service = ds.svc; save();
      if (name === 'home') { store.resched = null; go('servicio'); } else rerender();
      return;
    }
    if (ds.barber) {
      store.draft.barber = ds.barber;
      var s = svc(store.draft.service);
      if (store.draft.time && !slotState(store.draft.date, store.draft.barber, store.draft.time, s.dur, store.resched).free) store.draft.time = null;
      save(); rerender(); return;
    }
    if (ds.date) {
      store.draft.date = ds.date;
      var s2 = svc(store.draft.service);
      if (store.draft.time && !slotState(store.draft.date, store.draft.barber, store.draft.time, s2.dur, store.resched).free) store.draft.time = null;
      save(); rerender(); return;
    }
    if (ds.time) { store.draft.time = ds.time; save(); rerender(); return; }
    if (t.hasAttribute('data-confirm')) { confirmBooking(); return; }
    if (t.hasAttribute('data-ics')) { downloadIcs(); return; }
    if (t.hasAttribute('data-map')) { window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(B.address), '_blank', 'noopener'); return; }
    if (ds.modeGo) { setMode(ds.modeGo); return; }
    if (t.hasAttribute('data-brands')) { brandSheet(); return; }
    if (ds.cita) { openCita(ds.cita); return; }
    if (ds.resched) { startResched(ds.resched); return; }
    if (ds.cancel) { cancelSheet(ds.cancel); return; }
    if (t.hasAttribute('data-again')) { store.resched = null; normalizeDraft(); store.draft.time = null; save(); ui.stack = ['home', 'servicio']; render('fade'); return; }
    if (ds.day) {
      var days = dayList(), i = days.indexOf(ui.agendaDate) + (+ds.day);
      if (i >= 0 && i < days.length) { ui.agendaDate = days[i]; rerender(); }
      return;
    }
    if (ds.filter) { ui.agendaFilter = ds.filter; rerender(); return; }
    if (t.hasAttribute('data-walkin')) { ui.wi = null; go('sincita'); return; }
    if (ds.wiwho) { wiState().who = ds.wiwho; rerender(); return; }
    if (ds.wisvc) { wiState().service = ds.wisvc; rerender(); return; }
    if (t.hasAttribute('data-wisave')) { saveWalkin(); return; }
    if (ds.clientName) {
      var c = clientByName(ds.clientName);
      if (c) { ui.clientId = c.id; go('ficha'); }
      else { var bk = store.bookings.filter(function (b) { return b.client === ds.clientName && !b.walkin; })[0]; if (bk) { ui.clientId = 'nuevo'; ui.newClientBooking = bk.id; go('ficha'); } }
      return;
    }
    if (ds.rem) { openReminder(ds.rem); return; }
    if (t.id === 'waopen') {
      if (ui.msg && ui.msg.apptId) { var a = findAppt(ui.msg.apptId); if (a) { a.rem = true; save(); } }
      if (ui.msg && ui.msg.cid) { store.sentRet[ui.msg.cid] = TODAY; save(); }
      return;
    }
    if (ds.retsend) { store.sentRet[ds.retsend] = TODAY; save(); setTimeout(rerender, 60); toast('Se abrió tu <i>WhatsApp</i> con el mensaje listo'); return; }
    if (ds.cliseg) { ui.cliSeg = ds.cliseg; rerender(); return; }
    if (ds.client) { ui.clientId = ds.client; go('ficha'); return; }
    if (ds.newclient) { ui.clientId = 'nuevo'; ui.newClientBooking = ds.newclient; go('ficha'); return; }
    if (ds.return) {
      var cc = clientById(ds.return);
      ui.msg = { from: 'clientes', kind: 'return', cid: cc.id, name: cc.name, phone: cc.phone, ini: cc.ini, text: returnMsg(cc) };
      go('mensaje'); return;
    }
    if (ds.editsvc) { ui.editSvc = ds.editsvc; go('svcedit'); return; }
    if (t.hasAttribute('data-savesvc')) { saveSvc(); return; }
    if (t.hasAttribute('data-delsvc')) { delSvcSheet(); return; }
    if (t.hasAttribute('data-savehours')) { saveHours(); return; }
    if (ds.bwho) { blkState().who = ds.bwho; rerender(); return; }
    if (ds.bkind) { keepBlkTimes(); blkState().kind = ds.bkind; if (ds.bkind === 'comida' && blkState().from === '16:00') { blkState().from = '14:00'; blkState().to = '15:00'; } rerender(); return; }
    if (ds.bdate) { keepBlkTimes(); blkState().date = ds.bdate; rerender(); return; }
    if (t.hasAttribute('data-saveblk')) { saveBlock(); return; }
    if (ds.delblk) { store.blocks = store.blocks.filter(function (k) { return k.id !== ds.delblk; }); normalizeDraft(); save(); rerender(); toast('Bloqueo quitado'); return; }
    if (t.hasAttribute('data-reset')) { askReset(); return; }
    if (ds.tab) { ownerGo(ds.tab); return; }
  });
  el.addEventListener('input', function (e) {
    var d = store.draft, id = e.target.id;
    if (id === 'f-name') { d.name = e.target.value; save(); }
    if (id === 'f-phone') { d.phone = e.target.value; save(); }
    if (id === 'f-notes') { d.notes = e.target.value; save(); }
    if (id === 'wi-name') wiState().name = e.target.value;
    if (id === 'wi-phone') wiState().phone = e.target.value;
    if (id === 'cq') {
      ui.clientQuery = e.target.value;
      var pos = e.target.selectionStart;
      rerender();
      var q = current.querySelector('#cq'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} }
    }
  });
  el.addEventListener('focusin', function (e) {
    if (!/^(INPUT|SELECT)$/.test(e.target.tagName) || !e.target.closest('.scroll')) return;
    var tgt = e.target;
    setTimeout(function () { if (document.activeElement === tgt) tgt.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 320);
  });
  el.addEventListener('change', function (e) {
    var id = e.target.id;
    if (id === 'h-soff') {
      var row = current.querySelector('#h-sunrow'); if (row) row.classList.toggle('dim', !e.target.checked);
      var em = e.target.parentNode.querySelector('em'); if (em) em.textContent = e.target.checked ? 'Abierto' : 'Cerrado';
    }
    if (id === 'b-from') blkState().from = e.target.value;
    if (id === 'b-to') blkState().to = e.target.value;
  });
}
function keepBlkTimes() { var f = current.querySelector('#b-from'), t = current.querySelector('#b-to'); if (f) blkState().from = f.value; if (t) blkState().to = t.value; }

// barra del demo
barEl.addEventListener('click', function (e) {
  var b = e.target.closest('.seg-b');
  if (b) {
    var m = b.dataset.mode;
    if (m === ui.mode) return;
    var lb = store.backToConf && store.lastBooking && findAppt(store.lastBooking);
    if (m === 'cliente' && lb && live(lb) && ui.mode === 'dueno') { store.backToConf = false; ui.mode = 'cliente'; ui.stack = ['confirmacion']; render('fade'); return; }
    setMode(m);
    return;
  }
  if (e.target.closest('#reset')) askReset();
});
navEl.addEventListener('click', function (e) {
  var b = e.target.closest('button[data-tab]');
  if (b) ownerGo(b.dataset.tab);
});
document.getElementById('sheetbg').addEventListener('click', function (e) {
  var t = e.target.closest('button');
  if (t && t.hasAttribute('data-reset-yes')) { doReset(); return; }
  if (t && t.dataset.brand) { setBrand(t.dataset.brand); return; }
  if (t && t.dataset.cancelYes) { doCancel(t.dataset.cancelYes); return; }
  if (t && t.hasAttribute('data-delsvc-yes')) { doDelSvc(); return; }
  if ((t && t.hasAttribute('data-sheet-no')) || e.target === this) closeSheet();
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

// ---------- Inicio ----------
applyTheme();
normalizeDraft();
document.addEventListener('visibilitychange', function () { if (!document.hidden && isoOf(new Date()) !== TODAY) location.reload(); });
document.getElementById('reset-ic').style.setProperty('--i', 'url("' + ICONS['arrow-counter-clockwise'] + '")');
if (store.ui && store.ui.stack && store.ui.stack.length) {
  var su = store.ui;
  ui.stack = su.stack; ui.agendaDate = dayList().indexOf(su.agendaDate) >= 0 ? su.agendaDate : TODAY; ui.agendaFilter = su.agendaFilter || 'all';
  ui.msg = su.msg; ui.clientId = su.clientId; ui.newClientBooking = su.newClientBooking; ui.citaId = su.citaId; ui.editSvc = su.editSvc; ui.cliSeg = su.cliSeg || 'todos'; ui.ownerTab = su.ownerTab || 'agenda';
  var st = ui.stack;
  if ((st.indexOf('confirmacion') >= 0 && !findAppt(store.lastBooking)) || (st.indexOf('mensaje') >= 0 && !ui.msg) || (st.indexOf('tucita') >= 0 && !findAppt(ui.citaId))
    || (st.indexOf('svcedit') >= 0 && !ui.editSvc) || (st.indexOf('ficha') >= 0 && !ui.clientId) || st.indexOf('sincita') >= 0) ui.stack = [CLIENT_SCREENS[st[0]] ? 'home' : 'agenda'];
}
var hm = /^#cita-(.+)$/.exec(location.hash || '');
if (hm) {
  if (findAppt(hm[1])) { ui.citaId = hm[1]; ui.stack = ['tucita']; }
  try { history.replaceState({ i: 1 }, '', location.pathname + location.search); } catch (e) {}
}
render(null);

// para pruebas
window.__demo = { ENTRY: ENTRY, SWITCH: SWITCH, get store() { return store; }, get ui() { return ui; }, reset: doReset, setBrand: setBrand, NOW: NOW, TODAY: TODAY, home: function () { ui.stack = ['home']; render('fade'); } };
})();
