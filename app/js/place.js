/**
 * Ubicación del negocio.
 * Nominatim (OpenStreetMap) busca direcciones, sin llave.
 * Política de uso: como máximo una consulta por segundo, y solo cuando
 * alguien escribe. Leaflet y los mosaicos también salen de OSM, sin llave.
 * El color del mapa es un filtro de CSS sobre esos mosaicos, según el giro.
 */

import { getGiro } from './giros/index.js?v=3251423e05';
import { ic } from './icons.js?v=9435651878';

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';

let lastCall = 0;
let leafletPromise = null;
let liveMap = null;

const PUEBLA = { lat: 19.0414, lng: -98.2063, zoom: 13 };

export function numOrNull(v) {
  if (v == null) return null;
  if (typeof v === 'string' && v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** null, undefined y texto vacío no son un punto. Number(null) es 0 y no cuenta. */
export function hasCoords(biz) {
  if (!biz) return false;
  const lat = numOrNull(biz.lat);
  const lng = numOrNull(biz.lng);
  if (lat == null || lng == null) return false;
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

/** Saca latitud y longitud de una liga de Google Maps, cuando vienen escritas. */
export function parseMapsLink(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(s)) return { short: true };
  const patterns = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination|center)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /(-?\d{1,2}\.\d{4,}),\s*(-?\d{1,3}\.\d{4,})/,
  ];
  for (let i = 0; i < patterns.length; i++) {
    const m = s.match(patterns[i]);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  }
  return null;
}

function waitTurn() {
  const gap = 1100 - (Date.now() - lastCall);
  const delay = gap > 0 ? gap : 0;
  return new Promise((resolve) => {
    setTimeout(() => {
      lastCall = Date.now();
      resolve();
    }, delay);
  });
}

async function nominatim(path, signal) {
  await waitTurn();
  const res = await fetch(NOMINATIM + path, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error('nominatim');
  return res.json();
}

export function searchPlaces(q, signal) {
  const query = '&q=' + encodeURIComponent(q);
  // countrycodes limita a México. El viewbox acerca Puebla sin cerrar el resto del país.
  const path = '/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=mx'
    + '&viewbox=-98.45,19.25,-98.05,18.90&bounded=0' + query;
  return nominatim(path, signal);
}

export function reversePlace(lat, lng, signal) {
  const path = '/reverse?format=jsonv2&lat=' + encodeURIComponent(lat) + '&lon=' + encodeURIComponent(lng);
  return nominatim(path, signal);
}

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-leaflet]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = LEAFLET_CSS;
      css.setAttribute('data-leaflet', '1');
      document.head.appendChild(css);
    }
    const script = document.createElement('script');
    script.src = LEAFLET;
    script.async = true;
    script.onload = () => resolve(window.L);
    script.onerror = () => {
      leafletPromise = null;
      reject(new Error('leaflet'));
    };
    document.head.appendChild(script);
  });
  return leafletPromise;
}

function pinHtml() {
  const giro = getGiro(document.body.dataset.giro || 'barberia');
  const name = (giro && giro.icon) || 'scissors';
  const tilt = name === 'scissors' ? 'transform:rotate(-18deg)' : '';
  return '<span class="pin-mark" data-testid="place-pin">'
    + '<svg class="pin-svg" viewBox="0 0 36 48" aria-hidden="true">'
    + '<path d="M18 46.2S3.2 27.6 3.2 16.6a14.8 14.8 0 1 1 29.6 0C32.8 27.6 18 46.2 18 46.2z"/>'
    + '</svg>'
    + '<span class="pin-glyph">' + ic(name, 15, '#fff', tilt) + '</span>'
    + '</span>';
}

function pinIcon(L) {
  return L.divIcon({
    className: 'pin',
    html: pinHtml(),
    iconSize: [36, 48],
    iconAnchor: [18, 46],
  });
}

function addTiles(L, map) {
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  if (map.attributionControl) map.attributionControl.setPrefix('');
}

function addZoom(L, map) {
  const Zoom = L.Control.extend({
    options: { position: 'topright' },
    onAdd() {
      const wrap = L.DomUtil.create('div', 'map-zoom');
      wrap.innerHTML = '<button type="button" data-zoom="in" aria-label="Acercar" data-testid="map-zoom-in">' + ic('plus', 16) + '</button>'
        + '<button type="button" data-zoom="out" aria-label="Alejar" data-testid="map-zoom-out">' + ic('minus', 16) + '</button>';
      L.DomEvent.disableClickPropagation(wrap);
      L.DomEvent.disableScrollPropagation(wrap);
      wrap.addEventListener('click', (ev) => {
        const btn = ev.target.closest('button');
        if (!btn || !wrap.contains(btn)) return;
        ev.preventDefault();
        if (btn.getAttribute('data-zoom') === 'in') map.zoomIn();
        else map.zoomOut();
      });
      return wrap;
    },
  });
  map.addControl(new Zoom());
}

export function destroyMap() {
  if (liveMap) {
    liveMap.remove();
    liveMap = null;
  }
}

function setCoordsAttr(el, lat, lng) {
  if (!el) return;
  if (lat == null || lng == null) {
    el.removeAttribute('data-lat');
    el.removeAttribute('data-lng');
    return;
  }
  el.setAttribute('data-lat', String(lat));
  el.setAttribute('data-lng', String(lng));
}

export function placeEditorHtml(model) {
  const address = model && model.address ? model.address : '';
  return '<div class="place-box" id="place-box" data-testid="place-box">'
    + '<div class="sec"><h3>Ubicación</h3><span class="m2">opcional</span></div>'
    + '<p class="sub" style="margin-top:0">Busca la dirección, pega una liga de Google Maps o usa la del teléfono. Luego puedes mover el pin con el dedo.</p>'
    + '<div class="f"><label for="place-address">Dirección</label><div class="inp">'
    + '<input id="place-address" data-testid="place-address" value="' + escapeAttr(address) + '" placeholder="Calle, colonia, Puebla" autocomplete="off"></div></div>'
    + '<div class="hits" id="place-hits" hidden></div>'
    + '<p class="err" id="place-msg" hidden></p>'
    + '<div class="place-actions">'
    + '<button type="button" class="btn outline sm" id="place-geo" data-testid="use-location">Usar mi ubicación</button>'
    + '<button type="button" class="btn ghost sm" id="place-clear" data-testid="place-clear">Quitar punto</button>'
    + '</div>'
    + '<div class="place-map live" id="place-map" data-testid="place-map" data-mode="edit" data-pin-drag="1"></div>'
    + '<p class="helper">El mapa es de OpenStreetMap. La búsqueda no guarda nada fuera de este aparato.</p>'
    + '</div>';
}

function escapeAttr(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export function placeViewHtml(biz) {
  if (!hasCoords(biz)) return '';
  const dest = 'https://www.google.com/maps/dir/?api=1&destination=' + Number(biz.lat) + ',' + Number(biz.lng);
  const address = biz.address ? '<p class="sub" style="margin-top:0" data-testid="place-address-view">' + escapeAttr(biz.address) + '</p>' : '';
  return '<div class="place-view" data-testid="place-view">'
    + '<div class="sec"><h3>Dónde estamos</h3></div>'
    + address
    + '<div class="place-map quiet" id="place-map" data-testid="place-map" data-mode="view" data-scroll="page" data-lat="' + Number(biz.lat) + '" data-lng="' + Number(biz.lng) + '"></div>'
    + '<button type="button" class="map-unlock" data-map-unlock data-testid="map-unlock">Toca el mapa para moverlo</button>'
    + '<a class="btn outline sm" data-testid="como-llegar" href="' + dest + '" target="_blank" rel="noopener">Cómo llegar</a>'
    + '</div>';
}

export async function mountPlaceEditor(model) {
  destroyMap();
  const box = document.getElementById('place-map');
  const input = document.getElementById('place-address');
  if (!box || !input || !model) return;
  let searchTimer = 0;
  let searchCtrl = null;
  let reverseCtrl = null;
  let fromUs = false;
  let putPin = null;
  let dropPin = null;

  function showMsg(text) {
    const el = document.getElementById('place-msg');
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = text;
  }

  function paintHits(rows) {
    const list = document.getElementById('place-hits');
    if (!list) return;
    if (!rows || !rows.length) { list.hidden = true; list.innerHTML = ''; return; }
    list.hidden = false;
    list.innerHTML = rows.map((row, i) => {
      return '<button type="button" class="hit" data-hit="' + i + '" data-testid="place-hit">' + escapeAttr(row.display_name) + '</button>';
    }).join('');
    list.onclick = (ev) => {
      const btn = ev.target.closest('[data-hit]');
      if (!btn) return;
      const row = rows[Number(btn.getAttribute('data-hit'))];
      if (!row) return;
      applyPoint(Number(row.lat), Number(row.lon), row.display_name);
      list.hidden = true;
    };
  }

  function applyPoint(lat, lng, label) {
    model.lat = lat;
    model.lng = lng;
    if (label) {
      model.address = label;
      fromUs = true;
      input.value = label;
      fromUs = false;
    }
    setCoordsAttr(box, lat, lng);
    if (putPin) putPin(lat, lng);
  }

  async function lookupReverse(lat, lng) {
    if (reverseCtrl) reverseCtrl.abort();
    reverseCtrl = new AbortController();
    try {
      const data = await reversePlace(lat, lng, reverseCtrl.signal);
      const name = data && (data.display_name || '');
      if (name) {
        model.address = name;
        fromUs = true;
        input.value = name;
        fromUs = false;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  input.addEventListener('input', () => {
    model.address = input.value;
    const parsed = parseMapsLink(input.value);
    if (parsed && parsed.short) {
      showMsg('Esa liga corta no trae las coordenadas. Abre el mapa, copia la liga larga, o escribe la calle.');
      return;
    }
    if (parsed && parsed.lat != null) {
      showMsg('');
      applyPoint(parsed.lat, parsed.lng, '');
      lookupReverse(parsed.lat, parsed.lng);
      paintHits([]);
      return;
    }
    if (fromUs) return;
    model.lat = null;
    model.lng = null;
    setCoordsAttr(box, null, null);
    clearTimeout(searchTimer);
    const q = input.value.trim();
    if (q.length < 3) { paintHits([]); return; }
    searchTimer = setTimeout(async () => {
      if (searchCtrl) searchCtrl.abort();
      searchCtrl = new AbortController();
      try {
        const rows = await searchPlaces(q, searchCtrl.signal);
        if (input.value.trim() !== q) return;
        paintHits(Array.isArray(rows) ? rows : []);
        if (!rows || !rows.length) showMsg('No encontramos esa dirección en México.');
        else showMsg('');
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        showMsg('No se pudo buscar. Revisa tu conexión e inténtalo otra vez.');
      }
    }, 450);
  });

  const geo = document.getElementById('place-geo');
  if (geo) {
    geo.addEventListener('click', () => {
      if (!navigator.geolocation) { showMsg('Este aparato no comparte la ubicación.'); return; }
      showMsg('Buscando dónde estás…');
      navigator.geolocation.getCurrentPosition(async (pos) => {
        applyPoint(pos.coords.latitude, pos.coords.longitude, input.value);
        showMsg('');
        await lookupReverse(pos.coords.latitude, pos.coords.longitude);
      }, () => {
        showMsg('No pudimos leer la ubicación. Puedes buscar la calle o mover el pin.');
      }, { enableHighAccuracy: true, timeout: 8000 });
    });
  }
  const clear = document.getElementById('place-clear');
  if (clear) {
    clear.addEventListener('click', () => {
      model.lat = null;
      model.lng = null;
      setCoordsAttr(box, null, null);
      if (dropPin) dropPin();
    });
  }

  try {
    const L = await loadLeaflet();
    if (!document.getElementById('place-map')) return;
    const placed = hasCoords(model);
    const lat = placed ? Number(model.lat) : PUEBLA.lat;
    const lng = placed ? Number(model.lng) : PUEBLA.lng;
    const zoom = placed ? 16 : PUEBLA.zoom;
    const map = L.map(box, {
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: false,
    }).setView([lat, lng], zoom);
    addTiles(L, map);
    addZoom(L, map);
    let marker = null;
    function wire(m) {
      m.off('dragend');
      m.on('dragend', () => {
        const ll = m.getLatLng();
        model.lat = ll.lat;
        model.lng = ll.lng;
        setCoordsAttr(box, ll.lat, ll.lng);
        lookupReverse(ll.lat, ll.lng);
      });
    }
    function ensureMarker(atLat, atLng) {
      if (!marker) marker = L.marker([atLat, atLng], { icon: pinIcon(L), draggable: true }).addTo(map);
      else marker.setLatLng([atLat, atLng]);
      wire(marker);
      map._marker = marker;
      map.panTo([atLat, atLng]);
    }
    putPin = ensureMarker;
    dropPin = () => {
      if (!marker) return;
      map.removeLayer(marker);
      marker = null;
      map._marker = null;
    };
    if (placed) ensureMarker(Number(model.lat), Number(model.lng));
    map.on('click', (ev) => {
      const ll = ev.latlng;
      ensureMarker(ll.lat, ll.lng);
      model.lat = ll.lat;
      model.lng = ll.lng;
      setCoordsAttr(box, ll.lat, ll.lng);
      lookupReverse(ll.lat, ll.lng);
    });
    liveMap = map;
    setCoordsAttr(box, placed ? lat : null, placed ? lng : null);
    map.invalidateSize();
    map.setView([lat, lng], zoom, { animate: false });
    box.setAttribute('data-view-lat', String(lat));
    box.setAttribute('data-view-lng', String(lng));
    box.setAttribute('data-zoom', String(zoom));
    box.setAttribute('data-ready', '1');
    setTimeout(() => { if (liveMap === map) map.invalidateSize(); }, 60);
  } catch (err) {
    showMsg('No se pudo cargar el mapa. La dirección escrita sí se guarda.');
  }
}

export async function mountPlaceView() {
  destroyMap();
  const box = document.getElementById('place-map');
  if (!box || box.getAttribute('data-mode') !== 'view') return;
  const lat = numOrNull(box.getAttribute('data-lat'));
  const lng = numOrNull(box.getAttribute('data-lng'));
  if (!hasCoords({ lat, lng })) return;
  const unlock = document.querySelector('[data-map-unlock]');
  try {
    const L = await loadLeaflet();
    if (!document.getElementById('place-map')) return;
    const map = L.map(box, {
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: false,
      dragging: false,
      tap: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
    }).setView([lat, lng], 16);
    addTiles(L, map);
    L.marker([lat, lng], { icon: pinIcon(L), interactive: false }).addTo(map);
    map.touchZoom.disable();
    liveMap = map;
    if (unlock) {
      unlock.addEventListener('click', () => {
        const on = box.classList.toggle('live');
        box.classList.toggle('quiet', !on);
        if (on) {
          map.dragging.enable();
          map.touchZoom.enable();
          box.setAttribute('data-scroll', 'map');
          unlock.textContent = 'Listo, seguir bajando';
        } else {
          map.dragging.disable();
          map.touchZoom.disable();
          box.setAttribute('data-scroll', 'page');
          unlock.textContent = 'Toca el mapa para moverlo';
        }
      });
    }
    setTimeout(() => { if (liveMap === map) map.invalidateSize(); }, 60);
  } catch (err) {
    box.insertAdjacentHTML('afterend', '<p class="helper">No se pudo mostrar el mapa. El botón de cómo llegar sigue sirviendo.</p>');
  }
}
