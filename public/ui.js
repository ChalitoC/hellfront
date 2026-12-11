/* =====================================================================================
   HELLFRONT · ANUNCIOS Y AVISOS (corrección)
   El temporizador original de los anuncios de evento («PALADÍN…», «ARTILLERÍA CELESTIAL»…)
   solo avanzaba dentro de la simulación de la batalla: en pausa, en el menú de despliegue
   o en el celular de un invitado nunca se descontaba y el anuncio se quedaba congelado.
   Aquí cada anuncio dura un tiempo de reloj real y se quita siempre, pase lo que pase.
   ===================================================================================== */
(() => {
  'use strict';
  const SHOW_MS = 3200, MAX_QUEUE = 2, HARD_MAX_MS = 6000;
  const box = document.getElementById('banner');
  const Q = []; let until = 0, shownAt = 0;
  box.style.pointerEvents = 'none';
  function show(title, sub, col) {
    box.querySelector('b').textContent = title; box.querySelector('span').textContent = sub || '';
    box.style.setProperty('--c', col || '#fff'); box.className = 'show';
    shownAt = performance.now(); until = shownAt + SHOW_MS;
    G.shake = Math.min(1, (G.shake || 0) + 0.35);
  }
  function hide() { box.className = ''; until = 0; }
  /* sustituye al original; EV.banner se queda a 0 para que el contador antiguo no intervenga */
  evBanner = function (title, sub, col) {
    EV.banner = 0;
    if (until) { if (Q.length >= MAX_QUEUE) Q.shift(); Q.push([title, sub, col]); return; }
    show(title, sub, col);
  };
  setInterval(() => {
    EV.banner = 0;
    const now = performance.now();
    if (until && (now >= until || now - shownAt > HARD_MAX_MS)) { hide(); if (Q.length) { const q = Q.shift(); setTimeout(() => show(q[0], q[1], q[2]), 250); } }
    /* nunca durante menús ni fin de partida */
    if (until && (G.state === 'menu' || G.state === 'end')) { hide(); Q.length = 0; }
    /* por si algo externo dejó el anuncio visible sin temporizador */
    if (!until && box.className) box.className = '';
  }, 100);
  window.HF_BANNER = { clear() { Q.length = 0; hide(); } };
  const _reset = resetEvents;
  resetEvents = function () { const r = _reset.apply(this, arguments); Q.length = 0; hide(); return r; };

  /* ---- registro de bajas: en el celular, menos líneas y más breves ---- */
  const _feed = feed;
  feed = function (html) {
    _feed(html);
    if (!window.HF_TOUCH) return;
    const f = document.getElementById('feed'); if (!f) return;
    while (f.children.length > 3) f.removeChild(f.firstChild);
    const d = f.lastElementChild; if (d) { setTimeout(() => d.classList.add('old'), 2600); setTimeout(() => d.remove(), 3800); }
  };
})();
