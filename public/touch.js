/* =====================================================================================
   HELLFRONT · CONTROLES TÁCTILES (Android, iPhone y tabletas)
   Distribución (horizontal):
     arriba izquierda: pausa y registro de bajas · arriba centro: marcador
     arriba derecha: minimapa (tócalo para el mapa grande) y debajo ÓRDENES
     abajo izquierda: joystick (si lo mantienes hacia delante, corre solo)
     abajo centro: armas, sable, granada y dispositivos · encima: botón de ACCIÓN cuando toca
     abajo derecha: disparar, apuntar, saltar, agacharse y tumbarse
   Todo se recoloca al girar o cambiar de tamaño y respeta las zonas seguras del iPhone
   (muesca, isla dinámica y barra de inicio). Nada se solapa: si no cabe, se encoge.
   Se activa en pantallas táctiles (o con ?tactil=1 en la dirección para probarlo).
   ===================================================================================== */
(() => {
  'use strict';
  const force = /[?&](tactil|touch)=1/.test(location.search);
  const isTouch = force || (('ontouchstart' in window || navigator.maxTouchPoints > 0) && matchMedia('(pointer: coarse)').matches);
  if (!isTouch) return;
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const STANDALONE = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true || !!window.Capacitor;
  window.HF_TOUCH = true; document.body.classList.add('touch'); if (IOS) document.body.classList.add('ios');
  G.fallback = true; /* sin bloqueo de ratón en el móvil */
  try { if (!localStorage.getItem('hf_opt')) { OPT.q = 'baja'; applyQuality(); } } catch (e) {}

  const kd = code => document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  const ku = code => document.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
  const tapKey = (code, ms) => { kd(code); setTimeout(() => ku(code), ms || 60); };
  const LOOK = 1.45, RUN_AFTER = 0.7;
  const opt = { passive: false };

  /* iPhone: sin zoom con dos dedos ni doble toque; el audio se desbloquea con el primer toque */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), opt));
  document.addEventListener('touchend', () => { try { AU.init(); AU.c && AU.c.state === 'suspended' && !G.paused && AU.c.resume(); } catch (e) {} }, { passive: true });

  const css = document.createElement('style');
  css.textContent = `
  html,body{touch-action:manipulation;overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
  /* fuera todo lo que es de teclado y ratón */
  body.touch #cmds,body.touch #wbox,body.touch #badge,body.touch #squad,body.touch #prompt,body.touch #stance,body.touch #netbadge,body.touch #objtxt{display:none!important}
  /* minimapa arriba a la derecha, tamaño según la pantalla */
  body.touch #left{left:auto;bottom:auto;top:calc(var(--st) + 6px);right:calc(var(--sr) + 8px);gap:0}
  body.touch #minibox{width:var(--mm);height:var(--mm);border-width:1.5px}
  /* marcador arriba al centro, sin invadir la pausa ni el minimapa */
  body.touch #top{top:calc(var(--st) + 4px);width:calc(100% - 2 * (var(--mm) + 26px) - var(--sl) - var(--sr));max-width:560px;transform:translateX(-50%) scale(var(--hs));transform-origin:top center}
  body.touch #evm{display:none}
  body.touch #capbox{top:calc(var(--st) + 64px);width:min(240px,40%)}
  body.touch #msg{top:58%;font-size:clamp(12px,3.6vh,16px);letter-spacing:.1em}
  body.touch #offer{pointer-events:auto;cursor:pointer;z-index:42;top:calc(var(--st) + 30%);font-size:15px;padding:8px 16px}
  body.touch #offer small{font-size:0!important}body.touch #offer small::after{content:'Tócalo para usarlo';font-size:13px;letter-spacing:.08em}
  body.touch #hpw{bottom:calc(var(--sb) + var(--barh) + 16px);width:min(200px,30vw)}
  /* registro de bajas pequeño, debajo de la pausa */
  body.touch #feed{top:calc(var(--st) + 52px);left:calc(var(--sl) + 10px);max-width:min(34vw,220px);font-size:11px;gap:1px}
  body.touch #feed div{padding:0 5px;border-left-width:1.5px;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  /* anuncios de evento más bajos y discretos */
  body.touch #banner{top:calc(var(--st) + 66px);white-space:nowrap;padding:5px 0;left:calc(var(--sl) + max(var(--mm), 23vw));right:calc(var(--sr) + max(var(--mm), 23vw))}
  body.touch #banner b{font-size:clamp(14px,2.6vw,26px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}body.touch #banner span{font-size:11px;letter-spacing:.08em;text-align:center}
  canvas#gl{touch-action:none}
  /* menús: en pantallas bajas todo más compacto y con desplazamiento vertical */
  body.touch #menu.bf{overflow:hidden}
  body.touch #menu.bf .bfbody{max-height:calc(100% - 44px - var(--sb));overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding-left:calc(4vw + var(--sl));padding-right:calc(4vw + var(--sr));padding-bottom:70px;box-sizing:border-box}
  body.touch .bfnav{padding-left:calc(4vw + var(--sl));padding-right:calc(4vw + var(--sr))}
  @media (max-height:560px){
    body.touch .bfnav{padding-top:max(8px,var(--st))}body.touch .bfnav .tab{font-size:15px}body.touch .bfnav .brand{font-size:16px}body.touch .bfnav .brand .rk,body.touch .bfnav .brand .rk svg{width:30px;height:20px}
    body.touch .bfbody{padding-top:1.5vh}body.touch .bfbody .greet{font-size:17px;margin-bottom:1vh}
    body.touch .tiles{gap:5px}body.touch .tl .art{height:min(14vh,64px)}body.touch .tl .tx{min-height:0;padding:7px 9px 9px}
    body.touch .tl .tx b{font-size:17px}body.touch .tl .tx span{font-size:11.5px;line-height:1.25}
    body.touch .facpick{margin-top:1.5vh}body.touch .facpick>span{font-size:15px}body.touch .short{display:none}body.touch .fp{padding:5px 12px 5px 8px}body.touch .fp svg{width:30px;height:24px}body.touch .fp b{font-size:16px}body.touch .fp i{display:none}
    body.touch .setrow{margin-top:1.2vh}body.touch .setrow .seg{font-size:14px;padding:4px 9px}
    body.touch .bfbot{bottom:calc(var(--sb) + 8px);padding-left:calc(4vw + var(--sl));padding-right:calc(4vw + var(--sr))}body.touch .tb2,body.touch .go3{font-size:16px;padding:8px 14px}
  }
  #tc{position:fixed;inset:0;z-index:40;pointer-events:none;display:none;touch-action:none;font-family:'Barlow Condensed',sans-serif;color:#efe6d0}
  #tc.on{display:block}
  #tc .zone{position:absolute;top:0;bottom:0;pointer-events:auto}
  #tc .zl{left:0;width:44%}#tc .zr{right:0;width:56%}
  #tc .stick{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:2px solid rgba(232,224,204,.3);background:rgba(10,12,16,.2);pointer-events:none;opacity:.45;transition:opacity .15s}
  #tc .stick.act{opacity:1}
  #tc .stick i{position:absolute;left:50%;top:50%;width:50px;height:50px;margin:-25px 0 0 -25px;border-radius:50%;background:rgba(232,224,204,.5)}
  #tc .stick b{position:absolute;left:50%;top:-24px;transform:translateX(-50%);font:600 13px 'Barlow Condensed',sans-serif;letter-spacing:.1em;color:#ffb347;opacity:0;white-space:nowrap}
  #tc .stick.run{border-color:#ffb347;box-shadow:0 0 18px rgba(255,179,71,.45)}#tc .stick.run b{opacity:1}
  #tc .b{position:absolute;pointer-events:auto;border-radius:50%;background:rgba(10,12,16,.45);border:2px solid rgba(232,224,204,.4);display:flex;align-items:center;justify-content:center;flex-direction:column;font:600 20px 'Barlow Condensed',sans-serif;line-height:1;box-sizing:border-box}
  #tc .b small{font-size:9px;letter-spacing:.05em;opacity:.85;margin-top:2px}
  #tc .b.dn{background:rgba(194,161,92,.6);border-color:#e8dcc0}
  #tc .b.tg{background:rgba(122,29,24,.7);border-color:#ffb347}
  #tc .fire{border-color:rgba(255,120,80,.7);background:rgba(90,20,14,.35)}
  #tc .ord{border-radius:8px;font-size:13px;letter-spacing:.08em;padding:0 10px}
  #tc .bar{position:absolute;display:flex;pointer-events:none}
  #tc .slot{pointer-events:auto;position:relative;border-radius:8px;background:rgba(10,12,16,.55);border:2px solid rgba(232,224,204,.25);display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;box-sizing:border-box;flex:none}
  #tc .slot.on{border-color:#e8dcc0;background:rgba(194,161,92,.35)}
  #tc .slot.empty{opacity:.35}
  #tc .slot .ic{width:90%;height:45%;display:flex;align-items:center;justify-content:center;color:#efe6d0}
  #tc .slot .ic svg,#tc .slot .ic i{max-width:100%;max-height:100%}
  #tc .slot .ic .wsil{display:block;width:100%;height:100%;background:currentColor;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}
  #tc .slot em{font:600 11px 'Barlow Condensed',sans-serif;font-style:normal;margin-top:2px;letter-spacing:.03em;white-space:nowrap}
  #tc .slot .rl{position:absolute;left:0;bottom:0;height:3px;background:#ffb347;width:0}
  #tc .act{position:absolute;transform:translateX(-50%);pointer-events:auto;display:none;padding:10px 20px;border-radius:30px;background:rgba(194,161,92,.85);color:#120d0a;font:700 16px 'Barlow Condensed',sans-serif;letter-spacing:.05em;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,.5);max-width:60vw;overflow:hidden;text-overflow:ellipsis}
  #tc .act.show{display:block}#tc .act.dn{background:#f5ecd2}
  #tc .mini{position:absolute;pointer-events:auto;border-radius:50%}
  #tc .mapclose{position:fixed;inset:0;pointer-events:auto;display:none}
  #tcw{position:fixed;inset:0;z-index:45;display:none;background:rgba(3,5,9,.45);touch-action:none}
  #tcw.show{display:block}
  #tcw .w{position:absolute;width:112px;height:52px;margin:-26px 0 0 -56px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(8,12,18,.88);border:1px solid rgba(238,243,246,.45);border-radius:10px;font:700 16px 'Barlow Condensed',sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#eef3f6;box-sizing:border-box}
  #tcw .w small{font:500 10px 'Barlow Condensed',sans-serif;letter-spacing:.06em;opacity:.75;text-transform:none}
  #tcw .w.q{border-color:rgba(255,179,71,.6)}#tcw .w.dn{background:rgba(194,161,92,.6)}
  #tcw .hub{position:absolute;width:80px;height:80px;margin:-40px 0 0 -40px;border-radius:50%;display:flex;align-items:center;justify-content:center;text-align:center;background:rgba(8,12,18,.88);border:2px solid rgba(194,161,92,.7);font:700 13px 'Barlow Condensed',sans-serif;letter-spacing:.06em;color:#e8dcc0}
  #rotate{position:fixed;inset:0;z-index:99998;background:#0a0b0e;color:#e8e0cc;display:none;align-items:center;justify-content:center;text-align:center;font:600 22px 'Barlow Condensed',sans-serif;padding:24px}
  @media (orientation:portrait){#rotate.need{display:flex}}
  #iostip{position:fixed;left:50%;bottom:calc(var(--sb) + 10px);transform:translateX(-50%);z-index:9000;background:rgba(10,12,16,.92);border:1px solid rgba(194,161,92,.6);color:#efe6d0;font:500 14px 'Barlow Condensed',sans-serif;padding:8px 34px 8px 14px;border-radius:8px;max-width:92vw;display:none;line-height:1.3}
  #iostip b{color:#e8dcc0}#iostip i{position:absolute;right:10px;top:6px;font-style:normal;font-size:18px;opacity:.8}`;
  document.head.appendChild(css);

  /* ---------------- zonas seguras del iPhone (muesca / isla / barra de inicio) ---------------- */
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  document.body.appendChild(probe);
  const SAFE = { t: 0, r: 0, b: 0, l: 0 };
  function readSafe() { const cs = getComputedStyle(probe); SAFE.t = parseFloat(cs.paddingTop) || 0; SAFE.r = parseFloat(cs.paddingRight) || 0; SAFE.b = parseFloat(cs.paddingBottom) || 0; SAFE.l = parseFloat(cs.paddingLeft) || 0; }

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
  const $t = s => tc.querySelector(s);

  /* ---------------- distribución calculada (nada fuera de pantalla, nada encima de nada) ---------------- */
  const L = { u: 1, stickX: 0, stickY: 0, barH: 54 };
  const place = (el, o) => { for (const k in o) el.style[k] = typeof o[k] === 'number' ? o[k] + 'px' : o[k]; };
  function layout() {
    readSafe();
    const W = innerWidth, H = innerHeight, S = SAFE, u = Math.max(0.72, Math.min(1.25, Math.min(W, H) / 390)); L.u = u;
    const mm = Math.round(Math.max(72, Math.min(132, H * 0.27, W * 0.18)));
    const root = document.documentElement.style;
    root.setProperty('--sl', S.l + 'px'); root.setProperty('--sr', S.r + 'px'); root.setProperty('--st', S.t + 'px'); root.setProperty('--sb', S.b + 'px');
    root.setProperty('--mm', mm + 'px'); root.setProperty('--hs', Math.min(1, Math.max(0.72, u)).toFixed(3));
    const m = Math.round(12 * u), R = S.r + m, B = S.b + m;
    /* grupo de acción, abajo a la derecha */
    const fire = Math.round(86 * u), aim = Math.round(58 * u), sm = Math.round(50 * u), g = Math.round(10 * u);
    place($t('.fire'), { width: fire, height: fire, right: R, bottom: B, fontSize: Math.round(30 * u) + 'px' });
    place($t('.aim'), { width: aim, height: aim, right: R + fire + g, bottom: B });
    place($t('.jump'), { width: sm, height: sm, right: R + (fire - sm) / 2, bottom: B + fire + g });
    place($t('.crouch'), { width: sm, height: sm, right: R + fire + g * 0.6, bottom: B + fire - sm * 0.15 });
    place($t('.prone'), { width: sm, height: sm, right: R + fire + aim + g * 1.6, bottom: B + aim + g * 0.4 });
    const clusterW = fire + aim + g * 1.6 + sm + m; /* ancho ocupado desde el borde derecho seguro */
    /* minimapa (CSS) + ÓRDENES debajo */
    const ordH = Math.round(36 * u);
    place($t('.ord'), { height: ordH, right: S.r + 8, top: S.t + 6 + mm + Math.round(10 * u), fontSize: Math.round(13 * u) + 'px' });
    place($t('.pause'), { width: Math.round(40 * u), height: Math.round(40 * u), left: S.l + 10, top: S.t + 6, fontSize: Math.round(14 * u) + 'px' });
    /* si ÓRDENES chocara con SALTAR en pantallas muy bajas, ÓRDENES se va a la izquierda del minimapa */
    const ordBottom = S.t + 6 + mm + 10 * u + ordH, jumpTop = H - (B + fire + g + sm);
    if (ordBottom > jumpTop - 6) place($t('.ord'), { top: S.t + 6, right: S.r + 8 + mm + 10 });
    /* barra de armas: centrada en el hueco entre el borde izquierdo y el grupo de acción */
    const left0 = S.l + m, right0 = W - S.r - clusterW - m, avail = Math.max(160, right0 - left0);
    let sw = Math.round(60 * u), ss = Math.round(48 * u), gap = Math.round(5 * u);
    const need = 3 * sw + 3 * ss + 5 * gap; if (need > avail) { const k = avail / need; sw = Math.floor(sw * k); ss = Math.floor(ss * k); gap = Math.max(2, Math.floor(gap * k)); }
    const bh = Math.round(Math.min(54 * u, sw * 0.9)); L.barH = bh; root.setProperty('--barh', bh + 'px');
    const barW = 3 * sw + 3 * ss + 5 * gap, bx = Math.round(left0 + (avail - barW) / 2);
    const bar = $t('.bar'); place(bar, { left: bx, bottom: S.b + Math.round(8 * u), gap: gap });
    bar.querySelectorAll('.slot').forEach(s => place(s, { width: s.dataset.t === 'w' ? sw : ss, height: bh }));
    bar.dataset.sw = sw; bar.dataset.ss = ss;
    place($t('.act'), { left: bx + barW / 2, bottom: S.b + bh + Math.round(22 * u), fontSize: Math.round(16 * u) + 'px' });
    /* joystick en reposo: abajo a la izquierda, por encima de la barra si hace falta */
    const st = Math.round(120 * u); place($t('.stick'), { width: st, height: st, marginLeft: -st / 2, marginTop: -st / 2 });
    $t('.stick i').style.cssText = `width:${Math.round(50 * u)}px;height:${Math.round(50 * u)}px;margin:${-Math.round(25 * u)}px 0 0 ${-Math.round(25 * u)}px`;
    L.stickX = S.l + m + st / 2 + 6; L.stickY = H - S.b - Math.max(m + st / 2, bx < S.l + m + st ? bh + 18 + st / 2 : m + st / 2);
    if (!mv) { $t('.stick').style.left = L.stickX + 'px'; $t('.stick').style.top = L.stickY + 'px'; }
    $t('.zl').style.width = Math.max(30, Math.min(48, (bx + barW * 0.3) / W * 100)) + '%';
  }
  addEventListener('resize', () => setTimeout(layout, 60)); addEventListener('orientationchange', () => setTimeout(layout, 300));

  /* ---------------- joystick (corre solo si lo mantienes hacia delante) ---------------- */
  const stick = $t('.stick'), knob = stick.querySelector('i');
  let mv = null; const looks = new Map();
  const setMove = (dx, dy) => {
    const dz = 14 * L.u;
    keys.KeyW = dy < -dz && Math.abs(dy) > Math.abs(dx) * 0.4; keys.KeyS = dy > dz && Math.abs(dy) > Math.abs(dx) * 0.4;
    keys.KeyA = dx < -dz && Math.abs(dx) > Math.abs(dy) * 0.4; keys.KeyD = dx > dz && Math.abs(dx) > Math.abs(dy) * 0.4;
    mv.fwd = dy < -24 * L.u && Math.abs(dx) < Math.abs(dy) * 1.2;
  };
  const clearMove = () => { keys.KeyW = keys.KeyS = keys.KeyA = keys.KeyD = keys.ShiftLeft = false; stick.classList.remove('run', 'act'); knob.style.transform = ''; stick.style.left = L.stickX + 'px'; stick.style.top = L.stickY + 'px'; mv = null; };
  const zl = $t('.zl');
  zl.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; if (mv) return; mv = { id: t.identifier, x: t.clientX, y: t.clientY, fwd: false, ft: 0 }; stick.classList.add('act'); stick.style.left = t.clientX + 'px'; stick.style.top = t.clientY + 'px'; knob.style.transform = ''; }, opt);
  zl.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (mv && t.identifier === mv.id) { let dx = t.clientX - mv.x, dy = t.clientY - mv.y; const Ln = Math.hypot(dx, dy), m = 60 * L.u; if (Ln > m) { dx *= m / Ln; dy *= m / Ln; } knob.style.transform = `translate(${dx}px,${dy}px)`; setMove(dx, dy); } }, opt);
  const endMove = e => { e.preventDefault(); for (const t of e.changedTouches) if (mv && t.identifier === mv.id) clearMove(); };
  zl.addEventListener('touchend', endMove, opt); zl.addEventListener('touchcancel', endMove, opt);

  /* ---------------- mirar ---------------- */
  const lookStart = t => looks.set(t.identifier, { x: t.clientX, y: t.clientY });
  const lookMove = e => { for (const t of e.changedTouches) { const l = looks.get(t.identifier); if (!l) continue; mouse.dx += (t.clientX - l.x) * LOOK; mouse.dy += (t.clientY - l.y) * LOOK; l.x = t.clientX; l.y = t.clientY; } };
  const lookEnd = e => { for (const t of e.changedTouches) looks.delete(t.identifier); };
  const zr = $t('.zr');
  zr.addEventListener('touchstart', e => { e.preventDefault(); for (const t of e.changedTouches) lookStart(t); }, opt);
  zr.addEventListener('touchmove', e => { e.preventDefault(); lookMove(e); }, opt);
  zr.addEventListener('touchend', e => { e.preventDefault(); lookEnd(e); }, opt); zr.addEventListener('touchcancel', lookEnd, opt);

  /* ---------------- botones ---------------- */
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
  const mini = $t('.mini:not(.score)'), mapclose = $t('.mapclose');
  press(mini, () => { if (!UI.map) tapKey('KeyM'); });
  press(mapclose, () => { if (UI.map) tapKey('KeyM'); });
  const score = $t('.score');
  press(score, () => { keys.Tab = true; }, () => { keys.Tab = false; });
  const offer = document.getElementById('offer');
  if (offer) offer.addEventListener('touchstart', e => { e.preventDefault(); tapKey('KeyH'); }, opt);

  /* ---------------- barra de armas, sable, granada y dispositivos ---------------- */
  const bar = $t('.bar'); let barSig = '';
  function buildBar() {
    const c = CLS[P.cls]; if (!c || !P.W || !P.W.prim) { bar.innerHTML = ''; return; }
    const g = c.g, items = [{ k: 'prim', t: 'w' }, { k: 'side', t: 'w' }, { k: 'melee', t: 'w' }, { k: 'nade', t: 'n' }, { k: 0, t: 'g' }, { k: 1, t: 'g' }];
    bar.innerHTML = items.map(it => `<div class="slot" data-t="${it.t}" data-k="${it.k}"><div class="ic"></div><em></em><i class="rl"></i></div>`).join('');
    bar.querySelectorAll('.slot').forEach(s => {
      const t = s.dataset.t, k = s.dataset.k;
      s.querySelector('.ic').innerHTML = t === 'w' ? wico(P.W[k].id) : t === 'n' ? ICO.grenade : gadgetSil(g[+k]) || '<span style="font-size:16px">' + (+k + 3) + '</span>';
      press(s, () => {
        if (t === 'w') { if (P.possess || P.td || P.tdBy) return; if (P.cur === k && !P.dw) { if (k !== 'melee') startReload(); } else switchTo(k); }
        else if (t === 'n') tapKey('KeyG');
        else tapKey(+k === 0 ? 'Digit3' : 'Digit4');
      });
    });
    layout();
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

  /* ---------------- botón de ACCIÓN contextual ---------------- */
  const act = $t('.act'); let actKey = null, actHold = false, actHeld = null;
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
    if (label.length > 40) label = label.slice(0, 38) + '…';
    if (label !== act.dataset.l) { act.dataset.l = label; act.textContent = label ? '▶ ' + label.charAt(0).toUpperCase() + label.slice(1) : ''; }
    act.classList.toggle('show', !!label); actKey = key; actHold = hold;
  }
  act.addEventListener('touchstart', e => {
    e.preventDefault(); e.stopPropagation(); if (!actKey) return; act.classList.add('dn');
    if (actKey === 'Enter') { keys.Enter = true; setTimeout(() => keys.Enter = false, 250); return; }
    if (actKey === 'KeyE' && !actHold) { tapKey('KeyE'); return; }
    if (actHold) { actHeld = actKey; kd(actKey); setTimeout(() => { if (actHeld === actKey && actKey === 'KeyE') { ku('KeyE'); actHeld = null; } }, 520); }
    else tapKey(actKey);
  }, opt);
  const actUp = e => { e.preventDefault(); act.classList.remove('dn'); if (actHeld) { ku(actHeld); actHeld = null; } };
  act.addEventListener('touchend', actUp, opt); act.addEventListener('touchcancel', actUp, opt);

  /* ---------------- rueda de órdenes ---------------- */
  const OPTS = [
    ['attack', 'Atacar', 'el sector al que miras', 0], ['ammo', 'Munición', 'pedir a un apoyo', 1], ['defend', 'Defender', 'el sector al que miras', 0], ['medic', 'Médico', 'pedir curación', 1],
    ['follow', 'Seguirme', 'la escuadra va contigo', 0], ['spot', 'Avistar', 'marcar al enemigo', 1], ['hold', 'Mantener', 'quedarse aquí', 0], ['thanks', 'Gracias', '', 1]];
  function openWheel() {
    if (!P.alive) return; readSafe();
    const S = SAFE, W = innerWidth - S.l - S.r, Hh = innerHeight - S.t - S.b, cx = S.l + W / 2, cy = S.t + Hh / 2;
    const ry = Math.min(Hh / 2 - 30, 140), rx = Math.min(W / 2 - 62, ry * 1.45);
    wheel.innerHTML = `<div class="hub" style="left:${cx}px;top:${cy}px">${P.all ? 'TODAS LAS<br>ESCUADRAS' : 'ESCUADRA<br>ALFA'}</div>` + OPTS.map(([o, n, s, q], i) => { const a = i / 8 * Math.PI * 2; return `<div class="w${q ? ' q' : ''}" data-o="${o}" style="left:${cx + Math.sin(a) * rx}px;top:${cy - Math.cos(a) * ry}px">${n}<small>${s}</small></div>`; }).join('');
    wheel.classList.add('show');
    wheel.querySelectorAll('.w').forEach(w => w.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); const o = w.dataset.o; closeWheel(); if (['attack', 'defend', 'follow', 'hold'].includes(o)) playerOrder(o); else playerRequest(o); }, opt));
    const hub = wheel.querySelector('.hub'); hub.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); P.all = !P.all; AU.click(); hub.innerHTML = P.all ? 'TODAS LAS<br>ESCUADRAS' : 'ESCUADRA<br>ALFA'; }, opt);
  }
  function closeWheel() { wheel.classList.remove('show'); }
  wheel.addEventListener('touchstart', e => { e.preventDefault(); closeWheel(); }, opt);

  /* ---------------- avisos sin teclas: en el celular se habla de botones ---------------- */
  const _toast = toast;
  toast = function (text, ms, cls) {
    let t = String(text);
    t = t.replace(/\s*·?\s*\[Enter\] rendirse/i, ' · botón Rendirse')
      .replace(/Mantén Q para dar órdenes a tu escuadra\.?/i, 'Toca ÓRDENES para mandar a tu escuadra.')
      .replace(/Mantén Q para dar órdenes\.?/i, 'Toca ÓRDENES para mandar a tu escuadra.')
      .replace(/pulsa H para/i, 'toca el aviso para');
    return _toast(t, ms, cls);
  };

  /* ---------------- iPhone en Safari: consejo para pantalla completa ---------------- */
  if (IOS && !STANDALONE) {
    const tip = document.createElement('div'); tip.id = 'iostip';
    tip.innerHTML = 'Para jugar a pantalla completa: toca <b>Compartir</b> y luego <b>Agregar a pantalla de inicio</b>.<i>✕</i>';
    document.body.appendChild(tip);
    let seen = false; try { seen = localStorage.getItem('hf_iostip') === '1'; } catch (e) {}
    const hideTip = () => { tip.style.display = 'none'; try { localStorage.setItem('hf_iostip', '1'); } catch (e) {} };
    tip.addEventListener('touchstart', e => { e.preventDefault(); hideTip(); }, opt);
    setInterval(() => { if (!seen && tip.style.display !== 'none') tip.style.display = G.state === 'menu' && $('#menu').classList.contains('bf') ? 'block' : ''; }, 500);
    setTimeout(() => { seen = true; tip.style.display = 'none'; }, 25000);
  }

  /* ---------------- bucle: mostrar/ocultar, autocorrer y estados ---------------- */
  let wasOn = false, last = performance.now(), tBar = 0;
  const loop = now => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const on = G.state === 'play' && !G.paused && P.alive;
    if (on !== wasOn) { wasOn = on; tc.classList.toggle('on', on); if (on) layout(); if (!on) { clearMove(); mouse.l = false; looks.clear(); closeWheel(); tc.querySelectorAll('.dn').forEach(b => b.classList.remove('dn')); } }
    rot.classList.toggle('need', G.state === 'play');
    if (!on) { if (aimOn) { aimOn = false; mouse.r = false; $t('.aim').classList.remove('tg'); } return; }
    if (aimOn && !mouse.r) mouse.r = true;
    if (mv) { if (mv.fwd) mv.ft += dt; else mv.ft = 0; const run = mv.ft > RUN_AFTER; if (keys.ShiftLeft !== run) { keys.ShiftLeft = run; stick.classList.toggle('run', run); } }
    const down = P.down;
    ['.fire', '.aim', '.jump', '.crouch', '.prone', '.bar'].forEach(s => { $t(s).style.display = down || P.possess ? 'none' : ''; });
    mapclose.style.display = UI.map ? 'block' : 'none';
    tBar -= dt; if (tBar <= 0) {
      tBar = 0.12; updateBar(); updateAct();
      $t('.crouch').classList.toggle('tg', P.stance === 1); $t('.prone').classList.toggle('tg', P.stance === 2);
      const tr = document.getElementById('trow'); if (tr) { const r = tr.getBoundingClientRect(); place(score, { left: r.left, top: r.top, width: r.width, height: Math.max(30, r.height) }); }
      const mb = document.getElementById('minibox'); if (mb) { const r = mb.getBoundingClientRect(); place(mini, { left: r.left, top: r.top, width: r.width, height: r.height, display: r.width ? 'block' : 'none' }); }
    }
  };
  window.HF_LAYOUT = layout; window.HF_SAFE_PROBE = probe;
  layout(); requestAnimationFrame(loop);

  /* pantalla completa y horizontal al desplegar (Android en el navegador; en iPhone usa «Agregar a pantalla de inicio») */
  const goFull = () => {
    const d = document.documentElement;
    if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {});
  };
  document.addEventListener('click', e => { if (e.target && e.target.closest && e.target.closest('#deploy,.go2,.go3,.netbtn')) goFull(); }, true);
})();
