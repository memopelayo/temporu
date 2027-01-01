/**
 * TemporuLoginUI · Interacciones reales de interfaz, textos adaptativos de biometría,
 * saludos dinámicos y transición de identidad hacia/desde Temporu Master.
 *
 * IMPORTANTE (arquitectura):
 *   - Cero correos de administrador codificados en el frontend.
 *   - Cero verificaciones de permisos, autenticación o reconocimiento de dispositivo.
 *   - La transición hacia Temporu Master se activa exclusivamente mediante una señal
 *     externa enviada por la capa de integración (Supabase / seguridad de Temporu):
 *       1) TemporuLoginUI.transformTo('master', { reason, at: 'pre-password' | 'post-password' })
 *       2) document.dispatchEvent(new CustomEvent('temporu:identity-change', { detail: { brand: 'master', at: 'pre-password' } }))
 *   - Reversión a la identidad de origen (Negocios o Salud):
 *       TemporuLoginUI.revertIdentity()
 */
(function (global) {
  'use strict';

  var BRAND_COPY = {
    negocios: {
      title: 'Temporu Negocios · Iniciar sesión',
      eyebrow: 'Tu cuenta',
      h1First: 'Hola,<br>qué gusto verte.',
      leadFirst: 'Entra a tu agenda de Temporu Negocios.',
      emailPlaceholder: 'tú@negocio.com',
      leadBio: 'Tu agenda de negocio está lista. Entra con tu llave de acceso.',
      offerLead: 'La próxima vez podrás entrar a Temporu Negocios sin escribir tu contraseña.',
      offerSkip: 'Ahora no, ir a mi agenda',
      settingsLead: 'Administra las llaves de acceso vinculadas a tu cuenta de Temporu Negocios.',
      footNotePrefix: '¿Aún no tienes cuenta? ',
      footNoteLink: 'Crear cuenta',
      footNoteIsRevert: false
    },
    salud: {
      title: 'Temporu Salud · Iniciar sesión',
      eyebrow: 'Portal clínico',
      h1First: 'Hola,<br>qué gusto verte.',
      leadFirst: 'Entra a tu consultorio y agenda de pacientes.',
      emailPlaceholder: 'dra.sofia@consultorio.mx',
      leadBio: 'Tu agenda de consultas está lista. Entra con tu llave de acceso.',
      offerLead: 'Abre tu consultorio y agenda de pacientes más rápido la próxima vez.',
      offerSkip: 'Ahora no, ir al consultorio',
      settingsLead: 'Administra las llaves de acceso vinculadas a tu cuenta profesional de Temporu Salud.',
      footNotePrefix: '¿Aún no tienes cuenta? ',
      footNoteLink: 'Crear cuenta',
      footNoteIsRevert: false
    },
    master: {
      title: 'Temporu Master · Centro de control',
      eyebrow: 'Centro de control',
      h1First: 'Hola,<br>qué gusto verte.',
      leadFirst: 'Entra al centro privado de Temporu.',
      emailPlaceholder: 'nombre@temporu.com',
      leadBio: 'El centro privado de Temporu está listo. Entra con tu llave de acceso.',
      offerLead: 'La próxima vez podrás entrar al centro de control sin escribir tu contraseña.',
      offerSkip: 'Ahora no, ir al centro de control',
      settingsLead: 'Administra las llaves de acceso vinculadas a tu cuenta del centro de control.',
      footNotePrefix: 'Acceso privado · ',
      footNoteLink: 'Cambiar de cuenta',
      footNoteIsRevert: true
    }
  };

  var CAPABILITY_COPY = {
    faceid: {
      button: 'Entrar con Face ID',
      sub: 'Usar tu llave de acceso',
      optin: 'Configurar Face ID después de entrar',
      offerTitle: 'Activa el acceso con Face ID',
      offerCta: 'Activar Face ID'
    },
    touchid: {
      button: 'Entrar con Touch ID',
      sub: 'Usar tu llave de acceso',
      optin: 'Configurar Touch ID después de entrar',
      offerTitle: 'Activa el acceso con Touch ID',
      offerCta: 'Activar Touch ID'
    },
    fingerprint: {
      button: 'Entrar con huella',
      sub: 'Usar tu llave de acceso',
      optin: 'Configurar huella después de entrar',
      offerTitle: 'Activa el acceso con huella',
      offerCta: 'Activar huella'
    },
    'windows-hello': {
      button: 'Entrar con Windows Hello',
      sub: 'Usar tu llave de acceso',
      optin: 'Configurar Windows Hello después de entrar',
      offerTitle: 'Activa el acceso con Windows Hello',
      offerCta: 'Activar Windows Hello'
    },
    generic: {
      button: 'Entrar con llave de acceso',
      sub: 'Usa Face ID, huella o PIN de tu dispositivo',
      optin: 'Configurar llave de acceso después de entrar',
      offerTitle: 'Activa el acceso con llave biométrica',
      offerCta: 'Activar llave de acceso'
    }
  };

  var currentBrand = 'negocios';
  var originBrand = 'negocios';
  var isTransformed = false;
  var currentCapability = 'generic';
  var currentUser = { name: '', email: '' };

  function normalizeBrand(brand) {
    if (brand === 'salud') return 'salud';
    if (brand === 'master' || brand === 'admin') return 'master';
    return 'negocios';
  }

  function computeInitial(name) {
    var clean = String(name || 'T').replace(/^(Dr\.|Dra\.|Lic\.|Ing\.)\s+/i, '').trim();
    return (clean.charAt(0) || 'T').toUpperCase();
  }

  function setUser(user) {
    if (!user) return;
    if (user.name !== undefined) currentUser.name = String(user.name || '');
    if (user.email !== undefined) currentUser.email = user.email;
    document.body.setAttribute('data-user-name', currentUser.name);

    var initial = computeInitial(currentUser.name);
    document.querySelectorAll('[data-user="avatar"]').forEach(function (el) {
      el.textContent = initial;
    });
    document.querySelectorAll('[data-user="greeting"]').forEach(function (el) {
      el.replaceChildren(document.createTextNode('Hola de nuevo,'), document.createElement('br'), document.createTextNode(currentUser.name ? currentUser.name + '.' : 'qué gusto verte.'));
    });
    document.querySelectorAll('[data-user="switch"]').forEach(function (el) {
      el.textContent = currentUser.name ? '¿No eres ' + currentUser.name + '?' : '¿Otra cuenta?';
    });
  }

  function setCapability(capability) {
    currentCapability = CAPABILITY_COPY[capability] ? capability : 'generic';
    var copy = CAPABILITY_COPY[currentCapability];
    document.body.setAttribute('data-capability', currentCapability);

    document.querySelectorAll('[data-cap="button"]').forEach(function (el) { el.textContent = copy.button; });
    document.querySelectorAll('[data-cap="sub"]').forEach(function (el) { el.textContent = copy.sub; });
    document.querySelectorAll('[data-cap="optin"]').forEach(function (el) { el.textContent = copy.optin; });
    document.querySelectorAll('[data-cap="offerTitle"]').forEach(function (el) { el.textContent = copy.offerTitle; });
    document.querySelectorAll('[data-cap="offerCta"]').forEach(function (el) { el.textContent = copy.offerCta; });
  }

  function applyBrandCopy(brand) {
    var c = BRAND_COPY[brand] || BRAND_COPY.negocios;
    document.title = c.title;

    document.querySelectorAll('[data-copy="eyebrow"]').forEach(function (el) { el.textContent = c.eyebrow; });
    document.querySelectorAll('[data-copy="h1First"]').forEach(function (el) { el.innerHTML = c.h1First; });
    document.querySelectorAll('[data-copy="leadFirst"]').forEach(function (el) { el.textContent = c.leadFirst; });
    document.querySelectorAll('[data-copy="leadBio"]').forEach(function (el) { el.textContent = c.leadBio; });
    document.querySelectorAll('[data-copy="offerLead"]').forEach(function (el) { el.textContent = c.offerLead; });
    document.querySelectorAll('[data-copy="offerSkip"]').forEach(function (el) { el.textContent = c.offerSkip; });
    document.querySelectorAll('[data-copy="settingsLead"]').forEach(function (el) { el.textContent = c.settingsLead; });

    var emailInput = document.getElementById('login-email');
    if (emailInput) emailInput.setAttribute('placeholder', c.emailPlaceholder);
    var recEmail = document.getElementById('recovery-email');
    if (recEmail) recEmail.setAttribute('placeholder', c.emailPlaceholder);

    var fnPrefix = document.querySelector('[data-copy="footNotePrefix"]');
    var fnLink = document.querySelector('[data-copy="footNoteLink"]');
    if (fnPrefix) fnPrefix.textContent = c.footNotePrefix;
    if (fnLink) {
      fnLink.textContent = c.footNoteLink;
      if (c.footNoteIsRevert) {
        fnLink.setAttribute('data-revert-account', 'true');
      } else {
        fnLink.removeAttribute('data-revert-account');
      }
    }
  }

  function inferContextualMascotState() {
    var active = document.activeElement;
    if (!active) return 'reposo';
    if (active.id === 'login-email' || active.id === 'recovery-email') return 'correo';
    if (active.id === 'login-pass' || active.id === 'reset-pass' || active.id === 'reset-pass-confirm') {
      return active.type === 'text' ? 'contrasena-visible' : 'contrasena';
    }
    return 'reposo';
  }

  /**
   * Transforma la identidad visual (ej. Negocios/Salud -> Master) sin re-renderizar inputs,
   * preservando valores escritos, foco del teclado, posición del cursor y geometría del formulario.
   */
  function transformTo(brand, options) {
    var opts = options || {};
    var target = normalizeBrand(brand);
    var previous = currentBrand;

    // Capturar estado exacto de foco y cursor (sin tocar el DOM de los inputs)
    var activeEl = document.activeElement;
    var hasSelection = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA') && typeof activeEl.selectionStart === 'number';
    var selStart = hasSelection ? activeEl.selectionStart : null;
    var selEnd = hasSelection ? activeEl.selectionEnd : null;
    var selDir = hasSelection ? activeEl.selectionDirection : null;

    if (target === 'master' && previous !== 'master') {
      originBrand = previous;
      isTransformed = true;
    } else if (target !== 'master') {
      originBrand = target;
      isTransformed = false;
    }

    currentBrand = target;
    document.body.setAttribute('data-brand', target);
    document.body.setAttribute('data-origin-brand', originBrand);
    document.body.setAttribute('data-transformed', String(isTransformed));
    if (opts.at) {
      document.body.setAttribute('data-transform-at', opts.at);
    } else {
      document.body.removeAttribute('data-transform-at');
    }

    applyBrandCopy(target);
    if (opts.user) setUser(opts.user);

    var targetPose = opts.pose || (opts.at === 'post-password' ? 'exito' : 'entrada-saludo');
    var settleTo = opts.at === 'post-password' ? null : (opts.settleTo !== undefined ? opts.settleTo : inferContextualMascotState());

    if (global.TemporuMascot) {
      if (previous !== target && !opts.noMascotSwap) {
        global.TemporuMascot.swapBrand(target, {
          pose: targetPose,
          instant: !!opts.instant,
          settleTo: settleTo,
          settleDelay: typeof opts.settleDelay === 'number' ? opts.settleDelay : 1400
        });
      } else {
        global.TemporuMascot.setBrand(target);
        if (opts.at === 'post-password') {
          global.TemporuMascot.set('exito', { skipMotion: !!opts.instant });
        }
      }
    }

    // Garantizar preservación de foco y selección
    if (activeEl && activeEl !== document.body && document.activeElement !== activeEl && typeof activeEl.focus === 'function') {
      activeEl.focus({ preventScroll: true });
      if (hasSelection) {
        try { activeEl.setSelectionRange(selStart, selEnd, selDir || 'none'); } catch (e) {}
      }
    }

    var detail = {
      brand: target,
      previousBrand: previous,
      originBrand: originBrand,
      reason: opts.reason || 'external-signal',
      at: opts.at || 'pre-password'
    };
    // Mascot is already handled above; do not dispatch a duplicate immediate swap.
    document.dispatchEvent(new CustomEvent('temporu:identity-changed', { detail: detail }));
    return detail;
  }

  /**
   * Revierte a la identidad original desde la que se llegó a Master (Negocios o Salud).
   */
  function revertIdentity(options) {
    var opts = options || {};
    var target = originBrand || 'negocios';
    var previous = currentBrand;

    if (opts.clearInputs) {
      var emailInput = document.getElementById('login-email');
      var passInput = document.getElementById('login-pass');
      if (emailInput) emailInput.value = '';
      if (passInput) passInput.value = '';
    }

    var detail = transformTo(target, {
      reason: opts.reason || 'change-account',
      at: 'revert',
      instant: !!opts.instant,
      pose: opts.pose || 'entrada-saludo',
      settleTo: opts.settleTo !== undefined ? opts.settleTo : 'reposo'
    });

    document.dispatchEvent(new CustomEvent('temporu:identity-reverted', {
      detail: { brand: target, previousBrand: previous }
    }));
    return detail;
  }

  function getIdentity() {
    return {
      brand: currentBrand,
      originBrand: originBrand,
      isTransformed: isTransformed
    };
  }

  function bindRealInteractions() {
    var emailInput = document.getElementById('login-email');
    var passInput = document.getElementById('login-pass');
    var emailField = document.getElementById('field-email');
    var passField = document.getElementById('field-pass');

    if (emailInput) {
      emailInput.addEventListener('focus', function () {
        global.TemporuMascot.set('correo');
      });
      emailInput.addEventListener('input', function () {
        if (emailField) emailField.classList.remove('has-error');
        global.TemporuMascot.set('correo');
      });
    }

    if (passInput) {
      passInput.addEventListener('focus', function () {
        global.TemporuMascot.set(passInput.type === 'text' ? 'contrasena-visible' : 'contrasena');
      });
      passInput.addEventListener('input', function () {
        if (passField) passField.classList.remove('has-error');
        global.TemporuMascot.set(passInput.type === 'text' ? 'contrasena-visible' : 'contrasena');
      });
    }

    document.querySelectorAll('.toggle-pass').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var targetId = btn.getAttribute('aria-controls');
        var input = document.getElementById(targetId);
        if (!input) return;
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.setAttribute('aria-pressed', String(show));
        btn.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
        global.TemporuMascot.set(show ? 'contrasena-visible' : 'contrasena');
      });
    });

    var recEmail = document.getElementById('recovery-email');
    if (recEmail) {
      recEmail.addEventListener('focus', function () { global.TemporuMascot.set('correo'); });
    }
    var recPass1 = document.getElementById('reset-pass');
    var recPass2 = document.getElementById('reset-pass-confirm');
    [recPass1, recPass2].forEach(function (inp) {
      if (!inp) return;
      inp.addEventListener('focus', function () {
        global.TemporuMascot.set(inp.type === 'text' ? 'contrasena-visible' : 'contrasena');
      });
    });

    // Señal externa vía CustomEvent
    document.addEventListener('temporu:identity-change', function (ev) {
      if (!ev || !ev.detail || !ev.detail.brand) return;
      transformTo(ev.detail.brand, ev.detail);
    });

    document.addEventListener('temporu:identity-revert', function (ev) {
      revertIdentity((ev && ev.detail) || {});
    });

    // "Cambiar de cuenta" revierte a la identidad original si estaba en Master
    document.addEventListener('click', function (ev) {
      var revertLink = ev.target && ev.target.closest ? ev.target.closest('[data-revert-account], [data-to-password]') : null;
      if (!revertLink) return;
      if (revertLink.hasAttribute('data-revert-account') || (currentBrand === 'master' && isTransformed)) {
        ev.preventDefault();
        revertIdentity({ clearInputs: true });
      }
    });
  }

  function init() {
    var initialBrand = normalizeBrand(document.body.getAttribute('data-brand') || 'negocios');
    currentBrand = initialBrand;
    originBrand = initialBrand === 'master' ? 'negocios' : initialBrand;
    document.body.setAttribute('data-brand', initialBrand);
    document.body.setAttribute('data-origin-brand', originBrand);
    applyBrandCopy(initialBrand);

    var initialName = document.body.getAttribute('data-user-name') || '';
    setUser({ name: initialName });
    setCapability(document.body.getAttribute('data-capability') || 'generic');
    bindRealInteractions();
  }

  global.TemporuLoginUI = {
    BRAND_COPY: BRAND_COPY,
    CAPABILITY_COPY: CAPABILITY_COPY,
    setUser: setUser,
    setCapability: setCapability,
    transformTo: transformTo,
    revertIdentity: revertIdentity,
    getIdentity: getIdentity,
    init: init
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
