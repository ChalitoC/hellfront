/* =====================================================================================
   HELLFRONT · CONTROLES TÁCTILES SENCILLOS (Android / tabletas)
   - Izquierda: joystick. Si lo mantienes hacia delante un momento, echa a correr solo.
   - Derecha: arrastra para mirar. Botón grande para disparar (también sirve para mirar).
   - Abajo: tus armas, el sable, la granada y los dispositivos. Toca uno para usarlo;
     toca otra vez el arma que llevas para recargar.
   - Saltar · Agacharse · Tumbarse junto al disparo, y Apuntar.
   - Minimapa: tócalo para abrir el mapa grande (tócalo otra vez para cerrar).
   - Órdenes: abre una rueda con las órdenes y peticiones.
   - Botón de ACCIÓN: aparece solo cuando hay algo que hacer (montar, reanimar, reparar…).
   Se activa en pantallas táctiles (o con ?tactil=1 en la dirección para probarlo).
   ===================================================================================== */
(() => {
  'use strict';
  const force = /[?&](tactil|touch)=1/.test(location.search);
  const isTouch = force || (('ontouchstart' in window || navigator.maxTouchPoints > 0) && matchMedia('(pointer: coarse)').matches);
  if (!isTouch) return;
  window.HF_TOUCH = true; document.body.classList.add('touch');
  G.fallback = true; /* sin bloqueo de ratón en el móvil */
  try { if (!localStorage.getItem('hf_opt')) { OPT.q = 'baja'; applyQuality(); } } catch (e) {}

  const kd = code => document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  const ku = code => document.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
  const tapKey = (code, ms) => { kd(code); setTimeout(() => ku(code), ms || 60); };
  const LOOK = 1.45, RUN_AFTER = 0.7;
  const opt = { passive: false };

  const css = document.createElement('style');
  css.textContent = `
  html,body{touch-action:none;overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  /* fuera todo lo que es de teclado y ratón */
  body.touch #cmds,body.touch #wbox,body.touch #badge,body.touch #squad,body.touch #prompt{display:none!important}
  body.touch #minibox{width:112px;height:112px}
  body.touch #offer{pointer-events:auto;cursor:pointer;z-index:42}
  body.touch #netbadge{bottom:auto;top:4px;left:auto;right:8px;transform:none;font-size:11px}
  #tc{position:fixed;inset:0;z-index:40;pointer-events:none;display:none;font-family:'Barlow Condensed',sans-serif;color:#efe6d0}
  #tc.on{display:block}
  #tc .zone{position:absolute;top:0;bottom:0;pointer-events:auto}
  #tc .zl{left:0;width:44%}#tc .zr{right:0;width:56%}
  #tc .stick{position:absolute;width:124px;height:124px;margin:-62px 0 0 -62px;border-radius:50%;border:2px solid rgba(232,224,204,.35);background:rgba(10,12,16,.25);display:none;pointer-events:none}
  #tc .stick i{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(232,224,204,.5)}
  #tc .stick b{position:absolute;left:50%;top:-26px;transform:translateX(-50%);font:600 13px 'Barlow Condensed',sans-serif;letter-spacing:.1em;color:#ffb347;opacity:0;white-space:nowrap}
  #tc .stick.run{border-color:#ffb347;box-shadow:0 0 18px rgba(255,179,71,.45)}#tc .stick.run b{opacity:1}
  #tc .b{position:absolute;pointer-events:auto;border-radius:50%;background:rgba(10,12,16,.45);border:2px solid rgba(232,224,204,.4);display:flex;align-items:center;justify-content:center;flex-direction:column;font:600 22px 'Barlow Condensed',sans-serif;line-height:1}
  #tc .b small{font-size:10px;letter-spacing:.06em;opacity:.85;margin-top:3px}
  #tc .b.dn{background:rgba(194,161,92,.6);border-color:#e8dcc0}
  #tc .b.tg{background:rgba(122,29,24,.7);border-color:#ffb347}
  #tc .fire{width:94px;height:94px;right:20px;bottom:22px;font-size:34px;border-color:rgba(255,120,80,.7);background:rgba(90,20,14,.35)}
  #tc .aim{width:62px;height:62px;right:128px;bottom:24px}
  #tc .jump{width:54px;height:54px;right:30px;bottom:132px}
  #tc .crouch{width:54px;height:54px;right:98px;bottom:106px}
  #tc .prone{width:54px;height:54px;right:164px;bottom:92px}
  #tc .ord{width:auto;height:auto;padding:9px 12px;right:12px;top:30%;border-radius:8px;font-size:14px;letter-spacing:.08em}
  #tc .ord span{font-size:22px;margin-bottom:2px}
  #tc .pause{width:40px;height:40px;left:10px;top:10px;font-size:15px}
  /* barra de armas */
  #tc .bar{position:absolute;bottom:8px;left:calc(50% - 50px);transform:translateX(-50%);display:flex;gap:6px;pointer-events:none}
  #tc .slot{pointer-events:auto;position:relative;width:62px;height:54px;border-radius:8px;background:rgba(10,12,16,.55);border:2px solid rgba(232,224,204,.25);display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}
  #tc .slot.on{border-color:#e8dcc0;background:rgba(194,161,92,.35)}
  #tc .slot.empty{opacity:.35}
  #tc .slot .ic{width:54px;height:24px;display:flex;align-items:center;justify-content:center;color:#efe6d0}
  #tc .slot .ic svg,#tc .slot .ic i{max-width:54px;max-height:24px}
  #tc .slot .ic .wsil{display:block;width:54px;height:22px;background:currentColor;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}
  #tc .slot em{font:600 12px 'Barlow Condensed',sans-serif;font-style:normal;margin-top:2px;letter-spacing:.03em;white-space:nowrap}
  #tc .slot.sm{width:50px}
  #tc .slot .rl{position:absolute;left:0;bottom:0;height:3px;background:#ffb347;width:0}
  /* botón de acción */
  #tc .act{position:absolute;left:calc(50% - 50px);bottom:76px;transform:translateX(-50%);pointer-events:auto;display:none;padding:12px 22px;border-radius:30px;background:rgba(194,161,92,.85);color:#120d0a;font:700 18px 'Barlow Condensed',sans-serif;letter-spacing:.06em;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,.5)}
  #tc .act.show{display:block}#tc .act.dn{background:#f5ecd2}
  #tc .mini{position:absolute;pointer-events:auto;border-radius:50%}
  #tc .mapclose{position:fixed;inset:0;pointer-events:auto;display:none}
  /* rueda de órdenes */
  #tcw{position:fixed;inset:0;z-index:45;display:none;background:rgba(3,5,9,.45);touch-action:none}
  #tcw.show{display:block}
  #tcw .w{position:absolute;width:118px;height:58px;margin:-29px 0 0 -59px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(8,12,18,.88);border:1px solid rgba(238,243,246,.45);border-radius:10px;font:700 17px 'Barlow Condensed',sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#eef3f6}
  #tcw .w small{font:500 11px 'Barlow Condensed',sans-serif;letter-spacing:.08em;opacity:.75;text-transform:none}
  #tcw .w.q{border-color:rgba(255,179,71,.6)}#tcw .w.dn{background:rgba(194,161,92,.6)}
  #tcw .hub{position:absolute;width:86px;height:86px;margin:-43px 0 0 -43px;border-radius:50%;display:flex;align-items:center;justify-content:center;text-align:center;background:rgba(8,12,18,.88);border:2px solid rgba(194,161,92,.7);font:700 14px 'Barlow Condensed',sans-serif;letter-spacing:.06em;color:#e8dcc0}
  @media (max-height:400px){#tc .fire{width:84px;height:84px}#tc .jump{bottom:118px}#tc .crouch{bottom:96px}#tc .prone{bottom:82px}#tc .slot{width:56px;height:48px}#tc .slot.sm{width:44px}#tc .act{bottom:66px}}
  #rotate{position:fixed;inset:0;z-index:99998;background:#0a0b0e;color:#e8e0cc;display:none;align-items:center;justify-content:center;text-align:center;font:600 22px 'Barlow Condensed',sans-serif;padding:24px}
  @media (orientation:portrait){#rotate.need{display:flex}}`;
  document.head.appendChild(css);

  const tc = document.createElement('div'); tc.id = 'tc';
  tc.innerHTML = `<div class="zone zl"></div><div class="zone zr"></div><div class="stick"><i></i><b>CORRIENDO</b></div>
  <div class="mini"></div><div class="mini score" style="border-radius:6px"></div><div class="mapclose"></div>
  <div class="b fire" data-k="fire">✹</div><div class="b aim" data-k="aim">◎<small>APUNTAR</small></div>
  <div class="b jump" data-k="Space">▲<small>SALTAR</small></div><div class="b crouch" data-k="ControlLeft">▼<small>AGACHAR</small></div>
  <div class="b prone" data-k="KeyZ">▁<small>TUMBAR</small></div>
  <div class="b ord" data-k="ord">ÓRDENES</div><div class="b pause" data-k="Escape">❚❚</div>
  <div class="act"></div><div class="bar"></div>`;
  document.body.appendChild(tc);
  const wheel = document.createElement('div'); wheel.id = 'tcw'; document.body.appendChild(wheel);
  const rot = document.createElement('div'); rot.id = 'rotate'; rot.innerHTML = '<div>⟳<br>Gira el móvil en horizontal para jugar</div>'; document.body.appendChild(rot);

  /* ---------------- joystick (corre solo si lo mantienes hacia delante) ---------------- */
  const stick = tc.querySelector('.stick'), knob = stick.querySelector('i');
  let mv = null; const looks = new Map();
  const setMove = (dx, dy) => {
    const dz = 14;
    keys.KeyW = dy < -dz && Math.abs(dy) > Math.abs(dx) * 0.4; keys.KeyS = dy > dz && Math.abs(dy) > Math.abs(dx) * 0.4;
    keys.KeyA = dx < -dz && Math.abs(dx) > Math.abs(dy) * 0.4; keys.KeyD = dx > dz && Math.abs(dx) > Math.abs(dy) * 0.4;
    mv.fwd = dy < -24 && Math.abs(dx) < Math.abs(dy) * 1.2;
  };
  const clearMove = () => { keys.KeyW = keys.KeyS = keys.KeyA = keys.KeyD = keys.ShiftLeft = false; stick.style.display = 'none'; stick.classList.remove('run'); mv = null; };
  const zl = tc.querySelector('.zl');
  zl.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; if (mv) return; mv = { id: t.identifier, x: t.clientX, y: t.clientY, fwd: false, ft: 0 }; stick.style.display = 'block'; stick.style.left = t.clientX + 'px'; stick.style.top = t.clientY + 'px'; knob.style.transform = ''; }, opt);
  zl.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (mv && t.identifier === mv.id) { let dx = t.clientX - mv.x, dy = t.clientY - mv.y; const L = Math.hypot(dx, dy), m = 62; if (L > m) { dx *= m / L; dy *= m / L; } knob.style.transform = `translate(${dx}px,${dy}px)`; setMove(dx, dy); } }, opt);
  const endMove = e => { e.preventDefault(); for (const t of e.changedTouches) if (mv && t.identifier === mv.id) clearMove(); };
  zl.addEventListener('touchend', endMove, opt); zl.addEventListener('touchcancel', endMove, opt);

  /* ---------------- mirar ---------------- */
  const lookStart = t => looks.set(t.identifier, { x: t.clientX, y: t.clientY });
  const lookMove = e => { for (const t of e.changedTouches) { const l = looks.get(t.identifier); if (!l) continue; mouse.dx += (t.clientX - l.x) * LOOK; mouse.dy += (t.clientY - l.y) * LOOK; l.x = t.clientX; l.y = t.clientY; } };
  const lookEnd = e => { for (const t of e.changedTouches) looks.delete(t.identifier); };
  const zr = tc.querySelector('.zr');
  zr.addEventListener('touchstart', e => { e.preventDefault(); for (const t of e.changedTouches) lookStart(t); }, opt);
  zr.addEventListener('touchmove', e => { e.preventDefault(); lookMove(e); }, opt);
  zr.addEventListener('touchend', e => { e.preventDefault(); lookEnd(e); }, opt); zr.addEventListener('touchcancel', lookEnd, opt);

  /* ---------------- botones fijos ---------------- */
  let aimOn = false;
  const press = (el, down, up) => {
    el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('dn'); down(e); }, opt);
    const end = e => { e.preventDefault(); e.stopPropagation(); el.classList.remove('dn'); if (up) up(e); };
    el.addEventListener('touchend', end, opt); el.addEventListener('touchcancel', end, opt);
  };
  tc.querySelectorAll('.b').forEach(b => {
    const k = b.dataset.k;
    if (k === 'fire') { press(b, e => { mouse.l = true; for (const t of e.changedTouches) lookStart(t); }, e => { mouse.l = false; lookEnd(e); }); b.addEventListener('touchmove', e => { e.preventDefault(); lookMove(e); }, opt); }
    else if (k === 'aim') press(b, () => { aimOn = !aimOn; mouse.r = aimOn; b.classList.toggle('tg', aimOn); });
    else if (k === 'Space') press(b, () => { keys.Space = true; }, () => { keys.Space = false; });
    else if (k === 'ord') press(b, () => openWheel());
    else if (k === 'Escape') press(b, () => kd('Escape'));
    else press(b, () => tapKey(k));
  });
  /* minimapa -> mapa grande */
  const mini = tc.querySelector('.mini:not(.score)'), mapclose = tc.querySelector('.mapclose');
  press(mini, () => { if (!UI.map) tapKey('KeyM'); });
  press(mapclose, () => { if (UI.map) tapKey('KeyM'); });
  /* oferta de unidad especial: tocar el aviso */
  const offer = document.getElementById('offer');
  if (offer) offer.addEventListener('touchstart', e => { e.preventDefault(); tapKey('KeyH'); }, opt);
  /* marcador: mantener el dedo sobre los puntos de arriba */
  const score = tc.querySelector('.score');
  press(score, () => { keys.Tab = true; }, () => { keys.Tab = false; });

  /* ---------------- barra de armas, sable, granada y dispositivos ---------------- */
  const bar = tc.querySelector('.bar'); let barSig = '';
  function buildBar() {
    const c = CLS[P.cls]; if (!c || !P.W || !P.W.prim) { bar.innerHTML = ''; return; }
    const g = c.g, items = [
      { k: 'prim', t: 'w' }, { k: 'side', t: 'w' }, { k: 'melee', t: 'w' },
      { k: 'nade', t: 'n' }, { k: 0, t: 'g' }, { k: 1, t: 'g' }];
    bar.innerHTML = items.map(it => `<div class="slot${it.t !== 'w' ? ' sm' : ''}" data-t="${it.t}" data-k="${it.k}"><div class="ic"></div><em></em><i class="rl"></i></div>`).join('');
    bar.querySelectorAll('.slot').forEach(s => {
      const t = s.dataset.t, k = s.dataset.k;
      s.querySelector('.ic').innerHTML = t === 'w' ? wico(P.W[k].id) : t === 'n' ? ICO.grenade : gadgetSil(g[+k]) || '<span style="font-size:18px">' + (+k + 3) + '</span>';
      press(s, () => {
        if (t === 'w') { if (P.possess || P.td || P.tdBy) return; if (P.cur === k && !P.dw) { if (k !== 'melee') startReload(); } else switchTo(k); }
        else if (t === 'n') tapKey('KeyG');
        else tapKey(+k === 0 ? 'Digit3' : 'Digit4');
      });
    });
  }
  function updateBar() {
    const c = CLS[P.cls]; if (!c || !P.W || !P.W.prim) return;
    const sig = P.cls + '|' + P.W.prim.id + '|' + P.W.side.id + '|' + P.W.melee.id + '|' + c.g.join(',');
    if (sig !== barSig) { barSig = sig; buildBar(); }
    const g = c.g;
    bar.querySelectorAll('.slot').forEach(s => {
      const t = s.dataset.t, k = s.dataset.k, em = s.querySelector('em'); let txt = '', on = false, empty = false;
      if (t === 'w') { const w = P.W[k]; on = P.cur === k && !P.dw; txt = w.st.melee ? 'SABLE' : (on ? w.mag + '/' + w.res : String(w.mag + w.res)); empty = !w.st.melee && w.mag + w.res <= 0; s.querySelector('.rl').style.width = on && P.reload > 0 ? (1 - P.reload / P.reloadMax) * 100 + '%' : '0'; }
      else if (t === 'n') { txt = '× ' + (P.nades || 0); empty = !(P.nades > 0); }
      else { const i = +k, gk = g[i], D = GD[gk], ch = P.ch && P.ch[i], inf = gk === 'silbido' || D.inf, cd = gk === 'jeringa' && P.syrCd > 0, dwn = D.dw && P.dwW && P.dwW[D.dw];
        txt = cd ? P.syrCd.toFixed(1) + 's' : ch ? (ch.rechT > 0 ? Math.ceil(ch.rechT) + 's' : '×' + ch.n) : dwn ? '×' + (dwn.mag + dwn.res) : inf ? '∞' : '×' + P.gad[i];
        empty = cd || (ch ? ch.n <= 0 || ch.gapT > 0 : dwn ? dwn.mag + dwn.res <= 0 : P.gad[i] <= 0 && !inf); on = !!(D.dw && P.dw && P.dw.key === D.dw); }
      if (em.textContent !== txt) em.textContent = txt; s.classList.toggle('on', on); s.classList.toggle('empty', empty);
    });
  }

  /* ---------------- botón de ACCIÓN (lo que el juego te propone en ese momento) ---------------- */
  const act = tc.querySelector('.act'); let actKey = null, actHold = false, actHeld = null;
  const KMAP = { E: 'KeyE', F: 'KeyF', R: 'KeyR', T: 'KeyT', '3': 'Digit3', '4': 'Digit4', Enter: 'Enter', Q: 'KeyQ' };
  function updateAct() {
    let label = '', key = null, hold = false;
    if (P.gun) { label = 'Bajar del arma'; key = 'KeyE'; }
    else {
      const pr = document.getElementById('prompt'), html = pr ? pr.innerHTML : '';
      const m = html.match(/<kbd>([^<]+)<\/kbd>/);
      if (m && KMAP[m[1]]) { key = KMAP[m[1]]; hold = /mantener/i.test(html); label = html.replace(/<kbd>[^<]+<\/kbd>/g, '').replace(/\(mantener\)/i, '').replace(/<[^>]+>/g, '').replace(/^[\s·:]+/, '').trim(); }
      else if (!P.horse && P.alive && !P.down && typeof empNear === 'function' && empNear()) { label = 'Usar el arma fija'; key = 'KeyE'; }
    }
    if (label.length > 46) label = label.slice(0, 44) + '…';
    if (label !== act.dataset.l) { act.dataset.l = label; act.textContent = label ? '▶ ' + label.charAt(0).toUpperCase() + label.slice(1) : ''; }
    act.classList.toggle('show', !!label); actKey = key; actHold = hold;
  }
  act.addEventListener('touchstart', e => {
    e.preventDefault(); e.stopPropagation(); if (!actKey) return; act.classList.add('dn');
    if (actKey === 'Enter') { keys.Enter = true; setTimeout(() => keys.Enter = false, 250); return; }
    if (actKey === 'KeyE' && !actHold) { tapKey('KeyE'); return; }
    if (actHold) { actHeld = actKey; kd(actKey); setTimeout(() => { if (actHeld === actKey && actKey === 'KeyE') { ku('KeyE'); actHeld = null; } }, 520); } /* montar: basta con un toque */
    else tapKey(actKey);
  }, opt);
  const actUp = e => { e.preventDefault(); act.classList.remove('dn'); if (actHeld) { ku(actHeld); actHeld = null; } };
  act.addEventListener('touchend', actUp, opt); act.addEventListener('touchcancel', actUp, opt);

  /* ---------------- rueda de órdenes ---------------- */
  const OPTS = [
    ['attack', 'Atacar', 'el sector al que miras', 0], ['ammo', 'Munición', 'pedir a un apoyo', 1], ['defend', 'Defender', 'el sector al que miras', 0], ['medic', 'Médico', 'pedir curación', 1],
    ['follow', 'Seguirme', 'la escuadra va contigo', 0], ['spot', 'Avistar', 'marcar al enemigo', 1], ['hold', 'Mantener', 'quedarse aquí', 0], ['thanks', 'Gracias', '', 1]];
  function openWheel() {
    if (!P.alive) return;
    const W = innerWidth, Hh = innerHeight, cx = W / 2, cy = Hh / 2, R = Math.min(Hh * 0.33, 150);
    wheel.innerHTML = `<div class="hub" style="left:${cx}px;top:${cy}px">${P.all ? 'TODAS LAS<br>ESCUADRAS' : 'ESCUADRA<br>ALFA'}</div>` + OPTS.map(([o, n, s, q], i) => { const a = i / 8 * Math.PI * 2; return `<div class="w${q ? ' q' : ''}" data-o="${o}" style="left:${cx + Math.sin(a) * R * 1.35}px;top:${cy - Math.cos(a) * R}px">${n}<small>${s}</small></div>`; }).join('');
    wheel.classList.add('show');
    wheel.querySelectorAll('.w').forEach(w => w.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); w.classList.add('dn'); const o = w.dataset.o; closeWheel(); if (['attack', 'defend', 'follow', 'hold'].includes(o)) playerOrder(o); else playerRequest(o); }, opt));
    const hub = wheel.querySelector('.hub'); hub.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); P.all = !P.all; AU.click(); hub.innerHTML = P.all ? 'TODAS LAS<br>ESCUADRAS' : 'ESCUADRA<br>ALFA'; }, opt);
  }
  function closeWheel() { wheel.classList.remove('show'); }
  wheel.addEventListener('touchstart', e => { e.preventDefault(); closeWheel(); }, opt);

  /* ---------------- bucle: mostrar/ocultar y autocorrer ---------------- */
  let wasOn = false, last = performance.now(), tBar = 0;
  const loop = now => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const on = G.state === 'play' && !G.paused && P.alive;
    if (on !== wasOn) { wasOn = on; tc.classList.toggle('on', on); if (!on) { clearMove(); mouse.l = false; looks.clear(); closeWheel(); tc.querySelectorAll('.dn').forEach(b => b.classList.remove('dn')); } }
    if (!on) { if (aimOn) { aimOn = false; mouse.r = false; tc.querySelector('.aim').classList.remove('tg'); } rot.classList.toggle('need', G.state === 'play'); return; }
    rot.classList.toggle('need', true);
    if (aimOn && !mouse.r) mouse.r = true;
    /* correr solo: mantener el joystick hacia delante */
    if (mv) { if (mv.fwd) mv.ft += dt; else mv.ft = 0; const run = mv.ft > RUN_AFTER; if (keys.ShiftLeft !== run) { keys.ShiftLeft = run; stick.classList.toggle('run', run); } }
    /* abatido: solo joystick y el botón de rendirse */
    const down = P.down; tc.classList.toggle('down', down);
    ['.fire', '.aim', '.jump', '.crouch', '.prone', '.bar'].forEach(s => { tc.querySelector(s).style.display = down || P.possess ? 'none' : ''; });
    mapclose.style.display = UI.map ? 'block' : 'none';
    tBar -= dt; if (tBar <= 0) {
      tBar = 0.12; updateBar(); updateAct();
      const tr = document.getElementById('trow'); if (tr) { const r = tr.getBoundingClientRect(); Object.assign(score.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: Math.max(30, r.height) + 'px' }); }
      const mb = document.getElementById('minibox'); if (mb) { const r = mb.getBoundingClientRect(); Object.assign(mini.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', display: r.width ? 'block' : 'none' }); }
    }
  };
  requestAnimationFrame(loop);

  /* pantalla completa y horizontal al desplegar (en el navegador; la app ya lo es) */
  const goFull = () => {
    const d = document.documentElement;
    if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {});
  };
  document.addEventListener('click', e => { if (e.target && e.target.closest && e.target.closest('#deploy,.go2,.go3,.netbtn')) goFull(); }, true);
})();
