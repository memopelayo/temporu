/**
 * TemporuMascot · Controlador independiente de poses y animaciones de la mascota.
 * 100% desacoplado de la autenticación y sin secuencias automáticas continuas.
 *
 * Identidades soportadas: 'negocios' | 'salud' | 'master' (alias: 'admin' -> 'master')
 *
 * Estados semánticos independientes:
 *   'entrada-saludo'      -> pose 'saludo'           + anim-entrada-saludo (luego pasa a 'reposo')
 *   'reposo'              -> pose 'base'             + anim-reposo
 *   'correo'              -> pose 'mira-formulario'  + anim-correo
 *   'contrasena'          -> pose 'aparta-mirada'    + anim-contrasena
 *   'contrasena-visible'  -> pose 'tapa-ojos'        + anim-contrasena-visible
 *   'error'               -> pose 'sorpresa'         + anim-error
 *   'exito'               -> pose 'celebra'          + anim-exito (fire-and-forget, jamás bloquea)
 *
 * API pública:
 *   TemporuMascot.set(stateOrPose, options)
 *   TemporuMascot.setBrand('negocios' | 'salud' | 'master' | 'admin')
 *   TemporuMascot.swapBrand(brand, options)          // Transición elegante (se oculta tras el borde y reaparece saludando)
 *   TemporuMascot.playIntro()
 *   TemporuMascot.celebrate(onNavigateImmediately)   // Dispara celebración y ejecuta callback sin esperar
 *   TemporuMascot.reset()                            // Vuelve a 'reposo'
 *   TemporuMascot.setMotionMode('animated' | 'static')
 *   TemporuMascot.getState()
 *
 * Eventos en document:
 *   Escucha: 'temporu:mascot-set'   (detail: { state?, pose?, skipMotion? })
 *   Escucha: 'temporu:brand-change' (detail: { brand, swap?, pose?, instant?, settleTo? })
 *   Emite:   'temporu:mascot-change' (detail: { brand, state, pose, previousState })
 */
(function (global) {
  'use strict';

  var STATE_TO_POSE = {
    'entrada-saludo': 'saludo',
    'reposo': 'base',
    'correo': 'mira-formulario',
    'contrasena': 'aparta-mirada',
    'contrasena-visible': 'tapa-ojos',
    'error': 'sorpresa',
    'exito': 'celebra'
  };

  var POSE_TO_STATE = {
    'saludo': 'entrada-saludo',
    'base': 'reposo',
    'mira-formulario': 'correo',
    'aparta-mirada': 'contrasena',
    'tapa-ojos': 'contrasena-visible',
    'sorpresa': 'error',
    'celebra': 'exito'
  };

  var ANIM_CLASSES = [
    'anim-entrada-saludo',
    'anim-reposo',
    'anim-correo',
    'anim-contrasena',
    'anim-contrasena-visible',
    'anim-error',
    'anim-exito'
  ];

  var BRAND_PREFIX = {
    negocios: 'neg',
    salud: 'sal',
    master: 'master',
    admin: 'master'
  };

  var root = null;
  var initialized = false;
  var currentBrand = 'negocios';
  var currentState = 'reposo';
  var currentPose = 'base';
  var introTimer = null;
  var swapTimers = [];
  var pendingBrand = null;

  function normalizeBrand(brand) {
    if (brand === 'salud') return 'salud';
    if (brand === 'master' || brand === 'admin') return 'master';
    return 'negocios';
  }

  function ensureRoot() {
    if (!root) root = document.querySelector('[data-temporu-mascot]');
    return root;
  }

  function prefersReducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function clearIntroTimer() {
    if (introTimer) {
      global.clearTimeout(introTimer);
      introTimer = null;
    }
  }

  function clearSwapTimers() {
    while (swapTimers.length) {
      global.clearTimeout(swapTimers.pop());
    }
    if (ensureRoot()) {
      root.classList.remove('is-swapping-out', 'is-swapping-in', 'is-swapping-fade', 'is-fading');
    }
  }

  function resolveState(stateOrPose) {
    if (STATE_TO_POSE[stateOrPose]) {
      return { state: stateOrPose, pose: STATE_TO_POSE[stateOrPose] };
    }
    if (POSE_TO_STATE[stateOrPose]) {
      return { state: POSE_TO_STATE[stateOrPose], pose: stateOrPose };
    }
    return { state: 'reposo', pose: 'base' };
  }

  function applyBrandAssets(brand) {
    if (!ensureRoot()) return;
    var prefix = BRAND_PREFIX[brand] || 'neg';
    var basePath = root.getAttribute('data-assets') || 'assets/mascotas';
    root.querySelectorAll('.peek-layer').forEach(function (layer) {
      var pose = layer.getAttribute('data-pose');
      var file = basePath + '/mascota-' + prefix + '-' + pose;
      var source = layer.querySelector('source');
      var img = layer.querySelector('img');
      if (source) source.setAttribute('srcset', file + '.webp');
      if (img) img.setAttribute('src', file + '.webp');
    });
  }

  function applyAnimClass(state, skipMotion) {
    if (!ensureRoot()) return;
    ANIM_CLASSES.forEach(function (cls) {
      root.classList.remove(cls);
    });
    if (skipMotion || prefersReducedMotion() || root.getAttribute('data-motion') === 'static') {
      return;
    }
    var cls = 'anim-' + state;
    void root.offsetWidth;
    root.classList.add(cls);
  }

  function set(stateOrPose, options) {
    if (!ensureRoot()) return;
    var opts = options || {};
    if (!opts.keepIntroTimer) clearIntroTimer();
    if (!opts.keepSwap) {
      var target = pendingBrand;
      clearSwapTimers();
      if (target) setBrand(target);
      pendingBrand = null;
    }

    var resolved = resolveState(stateOrPose);
    var prevState = currentState;
    currentState = resolved.state;
    currentPose = resolved.pose;

    root.querySelectorAll('.peek-layer').forEach(function (layer) {
      layer.classList.toggle('is-active', layer.getAttribute('data-pose') === currentPose);
    });

    root.setAttribute('data-state', currentState);
    root.setAttribute('data-pose', currentPose);
    applyAnimClass(currentState, !!opts.skipMotion);

    document.dispatchEvent(new CustomEvent('temporu:mascot-change', {
      detail: {
        brand: currentBrand,
        state: currentState,
        pose: currentPose,
        previousState: prevState
      }
    }));
  }

  function setBrand(brand) {
    currentBrand = normalizeBrand(brand);
    applyBrandAssets(currentBrand);
  }

  /**
   * Intercambio elegante de mascota al cambiar de identidad:
   * - Normal: se oculta tras el borde derecho (240ms), cambia los assets a la nueva identidad
   *   y reaparece saludando (420ms spring), luego puede volver al estado contextual.
   * - Movimiento reducido o estático: desvanecimiento simple de opacidad (~140ms) o instantáneo.
   */
  function swapBrand(brand, options) {
    if (!ensureRoot()) return;
    var opts = options || {};
    var targetBrand = normalizeBrand(brand);
    var targetState = opts.pose || opts.state || 'entrada-saludo';
    var settleTo = opts.settleTo || null;
    var settleDelay = typeof opts.settleDelay === 'number' ? opts.settleDelay : 1500;
    var isReduced = prefersReducedMotion() || root.getAttribute('data-motion') === 'static';

    clearIntroTimer();
    clearSwapTimers();
    pendingBrand = targetBrand;

    if (opts.instant) {
      setBrand(targetBrand);
      pendingBrand = null;
      set(targetState, { skipMotion: true });
      if (typeof opts.onSwapped === 'function') opts.onSwapped();
      return;
    }

    if (isReduced) {
      root.classList.add('is-swapping-fade', 'is-fading');
      swapTimers.push(global.setTimeout(function () {
        setBrand(targetBrand);
        pendingBrand = null;
        set(targetState, { skipMotion: true, keepSwap: true });
        root.classList.remove('is-fading');
        if (typeof opts.onSwapped === 'function') opts.onSwapped();
        swapTimers.push(global.setTimeout(function () {
          root.classList.remove('is-swapping-fade');
          if (settleTo) set(settleTo, { skipMotion: true });
        }, 200));
      }, 130));
      return;
    }

    // Fase 1: se oculta tras el borde derecho
    root.classList.add('is-swapping-out');

    // Fase 2: cambia assets e identidad detrás del borde y reaparece saludando
    swapTimers.push(global.setTimeout(function () {
      setBrand(targetBrand);
      pendingBrand = null;
      set(targetState, { skipMotion: true, keepSwap: true });
      root.classList.remove('is-swapping-out');
      void root.offsetWidth;
      root.classList.add('is-swapping-in');
      if (typeof opts.onSwapped === 'function') opts.onSwapped();

      swapTimers.push(global.setTimeout(function () {
        root.classList.remove('is-swapping-in');
        if (settleTo) {
          swapTimers.push(global.setTimeout(function () {
            set(settleTo);
          }, settleDelay));
        }
      }, 440));
    }, 240));
  }

  function setMotionMode(mode) {
    if (!ensureRoot()) return;
    root.setAttribute('data-motion', mode === 'static' ? 'static' : 'animated');
  }

  function playIntro() {
    if (!ensureRoot()) return;
    clearIntroTimer();
    set('entrada-saludo', { keepIntroTimer: true });
    introTimer = global.setTimeout(function () {
      set('reposo');
    }, prefersReducedMotion() ? 1400 : 2100);
  }

  /**
   * Dispara la celebración de forma no bloqueante (fire-and-forget).
   * Cuando la identidad activa es Master, celebra automáticamente con la mascota Master.
   */
  function celebrate(onProceedImmediately) {
    set('exito');
    if (typeof onProceedImmediately === 'function') {
      onProceedImmediately();
    }
  }

  function reset() {
    set('reposo');
  }

  function init() {
    if (initialized || !ensureRoot()) return;
    initialized = true;
    var initialBrand = document.body.getAttribute('data-brand') || 'negocios';
    setBrand(initialBrand);

    document.addEventListener('temporu:mascot-set', function (ev) {
      if (!ev || !ev.detail) return;
      var target = ev.detail.state || ev.detail.pose;
      if (target) set(target, ev.detail);
    });

    document.addEventListener('temporu:brand-change', function (ev) {
      if (ev && ev.detail && ev.detail.brand) {
        if (ev.detail.swap) {
          swapBrand(ev.detail.brand, ev.detail);
        } else {
          setBrand(ev.detail.brand);
        }
      }
    });
  }

  global.TemporuMascot = {
    STATES: Object.keys(STATE_TO_POSE),
    BRANDS: ['negocios', 'salud', 'master'],
    init: init,
    set: set,
    setBrand: setBrand,
    swapBrand: swapBrand,
    setMotionMode: setMotionMode,
    playIntro: playIntro,
    celebrate: celebrate,
    reset: reset,
    getState: function () {
      return { brand: currentBrand, state: currentState, pose: currentPose };
    }
  };

  init();
  if (!initialized) {
    document.addEventListener('DOMContentLoaded', init);
  }
})(window);
