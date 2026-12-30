/* Temporu · Portada de dos divisiones: dos carruseles independientes */
(function () {
  'use strict';
  var AUTOPLAY_MS = 5000;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function initCarousel(root) {
    var slides = Array.prototype.slice.call(root.querySelectorAll('.slide'));
    var dots = Array.prototype.slice.call(root.querySelectorAll('.dot'));
    var prevBtn = root.querySelector('.prev');
    var nextBtn = root.querySelector('.next');
    var viewport = root.querySelector('.viewport');
    var track = root.querySelector('.track');
    var peek = root.querySelector('.peek');
    var total = slides.length;
    var index = 0;
    var timer = null;
    var paused = { hover: false, focus: false, touch: false, hidden: false };

    function setPeek() {
      if (!peek) return;
      var nextImg = slides[(index + 1) % total].querySelector('img');
      peek.src = nextImg.currentSrc || nextImg.src;
      peek.width = nextImg.width;
      peek.height = nextImg.height;
    }

    function go(to, userAction) {
      var next = (to + total) % total;
      if (next === index) return;
      var forward = ((next - index + total) % total) <= total / 2;
      slides.forEach(function (s, i) {
        var active = i === next;
        s.classList.toggle('is-active', active);
        s.classList.toggle('is-prev', !active && (i === index) && forward);
        if (!active && i !== index) s.classList.toggle('is-prev', !forward);
        if (active) {
          s.removeAttribute('aria-hidden');
        } else {
          s.setAttribute('aria-hidden', 'true');
        }
      });
      dots.forEach(function (d, i) {
        d.classList.toggle('is-active', i === next);
        if (i === next) d.setAttribute('aria-current', 'true');
        else d.removeAttribute('aria-current');
      });
      index = next;
      setPeek();
      if (userAction) restart();
    }

    function canPlay() {
      return !reduceMotion.matches && !paused.hover && !paused.focus && !paused.touch && !paused.hidden;
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function start() { stop(); if (canPlay()) timer = setInterval(function () { go(index + 1); }, AUTOPLAY_MS); }
    function restart() { start(); }

    if (prevBtn) prevBtn.addEventListener('click', function () { go(index - 1, true); });
    if (nextBtn) nextBtn.addEventListener('click', function () { go(index + 1, true); });
    dots.forEach(function (d, i) { d.addEventListener('click', function () { go(i, true); }); });

    // Teclado cuando el panel (o algo dentro) tiene el foco
    root.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1, true); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1, true); }
      else if (e.key === 'Home') { e.preventDefault(); go(0, true); }
      else if (e.key === 'End') { e.preventDefault(); go(total - 1, true); }
    });

    // Pausa al pasar el cursor o al enfocar
    root.addEventListener('mouseenter', function () { paused.hover = true; stop(); });
    root.addEventListener('mouseleave', function () { paused.hover = false; start(); });
    root.addEventListener('focusin', function () { paused.focus = true; stop(); });
    root.addEventListener('focusout', function (e) {
      if (!root.contains(e.relatedTarget)) { paused.focus = false; start(); }
    });

    // Deslizar / arrastrar
    var startX = 0, startY = 0, dx = 0, dragging = false, pointerId = null;
    viewport.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true; pointerId = e.pointerId; startX = e.clientX; startY = e.clientY; dx = 0;
      paused.touch = true; stop();
    });
    viewport.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== pointerId) return;
      dx = e.clientX - startX;
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - startY)) viewport.classList.add('is-dragging');
    });
    function endDrag(e) {
      if (!dragging || (e && e.pointerId !== pointerId)) return;
      dragging = false; pointerId = null;
      viewport.classList.remove('is-dragging');
      if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
      paused.touch = false;
      start();
    }
    viewport.addEventListener('pointerup', endDrag);
    viewport.addEventListener('pointercancel', endDrag);
    viewport.addEventListener('pointerleave', function (e) { if (dragging && e.pointerType === 'mouse') endDrag(e); });
    viewport.addEventListener('dragstart', function (e) { e.preventDefault(); });

    document.addEventListener('visibilitychange', function () { paused.hidden = document.hidden; start(); });
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', start);

    // Mientras avanza solo, no anunciar cada cambio; al interactuar, sí.
    root.addEventListener('pointerdown', function () { track.setAttribute('aria-live', 'polite'); });

    setPeek();
    start();
  }

  document.querySelectorAll('[data-carousel]').forEach(initCarousel);
})();
