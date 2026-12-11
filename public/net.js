/* =====================================================================================
   HELLFRONT · EN LÍNEA (cooperativo, hasta 3 jugadores en el mismo bando contra la IA)
   -------------------------------------------------------------------------------------
   Cómo funciona:
   - Quien crea la sala es el ANFITRIÓN: su navegador simula la batalla completa (bots,
     demonios, élites, sectores, puntos) exactamente igual que en una partida normal.
   - Los demás jugadores mueven y disparan a su soldado en su propio dispositivo (sin
     retraso al apuntar) y mandan al anfitrión su posición, animación y los impactos que
     hacen. El anfitrión les devuelve ~15 veces por segundo el estado del campo de batalla.
   - En el mundo del anfitrión cada jugador remoto es un soldado aliado más: los bots le
     disparan, los médicos lo reaniman y cuenta para capturar sectores.
   Este archivo no modifica el juego original: envuelve algunas de sus funciones.
   ===================================================================================== */
(() => {
  'use strict';
  const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  const NET = window.NET = {
    role: null, ws: null, id: 0, code: '', live: false, hostName: '',
    name: LS('hf_name') || 'Soldado', server: '',
    peers: new Map(),      /* anfitrión: id -> { id, name, pup } */
    ents: new Map(),       /* cliente: id de red -> marioneta */
    lobby: [],             /* nombres en la sala (para la pantalla de espera) */
    fx: [], fo: {}, replay: false, seq: 100, infoSent: new Set(), byId: new Map(),
    tSnap: 0, tSend: 0, tInfo: 0, lastRx: 0, ping: 0, feedSkip: -1, cfg: null, pHorses: new Set()
  };
  const SNAP_DT = 1 / 12, SEND_DT = 1 / 20, MAX_FX = 70;
  const r2 = v => Math.round((v || 0) * 100) / 100, r3 = v => Math.round((v || 0) * 1000) / 1000;
  const HOST_PID = 1, pidOf = peerId => 10 + peerId;
  const isEl = u => !!u.elite && !u.E; /* élite de verdad (Paladín / Bruja), no un demonio de élite */

  /* ---------------- servidor ---------------- */
  function defaultServer() {
    /* abierto desde el propio servidor del juego (PC o Render): ese mismo servidor */
    if (/^https?:$/.test(location.protocol) && (location.port || !/^(localhost|127\.0\.0\.1)$/.test(location.hostname))) return location.origin;
    /* app (APK): la dirección que escribió el jugador o la de config.js */
    const saved = LS('hf_srv'); if (saved) return saved;
    return window.HF_SERVER || '';
  }
  NET.server = defaultServer();
  const wsUrl = s => { s = String(s || '').trim().replace(/\/+$/, ''); if (!/^(https?|wss?):\/\//.test(s)) s = 'http://' + s; return s.replace(/^http/, 'ws'); };

  function connect(onOpen, onFail) {
    if (NET.ws) { try { NET.ws.onclose = null; NET.ws.close(); } catch (e) {} }
    let ws; try { ws = new WebSocket(wsUrl(NET.server)); } catch (e) { onFail('Dirección de servidor no válida'); return; }
    NET.ws = ws; let opened = false;
    const to = setTimeout(() => { if (!opened) { try { ws.close(); } catch (e) {} onFail('El servidor no responde. Si está en Render puede tardar ~1 minuto en despertar: vuelve a intentarlo.'); } }, 70000);
    ws.onopen = () => { opened = true; clearTimeout(to); onOpen(); };
    ws.onmessage = e => onRaw(e.data);
    ws.onerror = () => {};
    ws.onclose = () => { clearTimeout(to); if (!opened) { onFail('No se pudo conectar con ' + NET.server); return; } if (NET.ws === ws) onDisconnect(); };
  }
  const wsSend = s => { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(s); };
  const bcast = o => wsSend(JSON.stringify(o));                     /* anfitrión -> todos */
  const sendTo = (id, o) => wsSend('@' + id + '|' + JSON.stringify(o)); /* anfitrión -> uno */
  const toHost = o => wsSend(JSON.stringify(o));                    /* jugador -> anfitrión */

  function onRaw(raw) {
    if (typeof raw !== 'string') return; NET.lastRx = performance.now();
    if (raw.charCodeAt(0) === 123) { let m; try { m = JSON.parse(raw); } catch (e) { return; } return NET.role === 'host' ? hostMsg(0, m) : clientMsg(m); }
    const k = raw.indexOf('|'); if (k < 0) return; let m; try { m = JSON.parse(raw.slice(k + 1)); } catch (e) { return; }
    hostMsg(+raw.slice(0, k), m);
  }
  function onDisconnect() {
    const was = NET.role; netReset();
    if (!was) return;
    toast('Conexión con el servidor perdida', 5000, 'bad');
    safeExitToMain();
  }
  function netReset() {
    NET.role = null; NET.live = false; NET.peers.clear(); NET.lobby = []; NET.code = ''; NET.cfg = null;
    if (NET.ws) { const w = NET.ws; NET.ws = null; try { w.onclose = null; w.close(); } catch (e) {} }
    removePuppetHorses();
  }
  function clearOrbs() { (NET.orbs || []).forEach(o => scene.remove(o.m)); if (NET.orbs) NET.orbs.length = 0; }
  function removePuppetHorses() { clearOrbs(); NET.pHorses.forEach(h => { try { rmFx(h.rig.root); } catch (e) {} }); NET.pHorses.clear(); [...allies, ...foes].forEach(u => { if (u.pup && u.horse) u.horse = null; }); }
  function safeExitToMain() {
    try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
    G.paused = false; $('#pause').className = ''; G.over = true; G.state = 'menu'; P.alive = false; mouse.l = mouse.r = false;
    ['#tmap', '#sb', '#wheel', '#banner'].forEach(s => { const e = $(s); if (e) e.className = ''; });
    removePuppetHorses(); _resetGame(SEL.mode, SEL.size); G.over = false; openMain();
  }

  /* =========================== REGISTROS DE ESTADO ===========================
     soldado / demonio: [id, tipo, x, y, z, giro, vx, vz, banderas, vida%, sp, dir, aim, rec, rl, mel, bay, prone, thr, crouch, look, hit, atk, cast, (humanos: arma, clase, especial)]
     élite:              [id, 2, x, y, z, giro, vx, vz, banderas, vida%, alt, swT, thT, castT, espada, guard, aimYaw, regen]
     banderas: 1 vivo · 2 abatido · 4 montado (pose) · 8 esprint · 16 a caballo · 32 avistado · 64 sin reanimación · 128 enfurecido */
  function flagsOf(u) {
    const A = u.anim || {}; let f = 0;
    if (u === P ? P.alive : u.alive) f |= 1; if (u.down) f |= 2; if (A.sit) f |= 4; if (A.sprint) f |= 8;
    if (u.mounted || u.horse || u.hz) f |= 16; if (u !== P && isSpotted(u)) f |= 32; if (u.noRev) f |= 64; if (u.enraged) f |= 128; return f;
  }
  function recS(id, u, kind) {
    const R = u.rig, A = u.anim, rp = R.root.position;
    return [id, kind, r2(rp.x), r2(rp.y), r2(rp.z), r3(R.root.rotation.y), r2(u.vx), r2(u.vz), flagsOf(u), Math.round(clamp(u.hp / (u.maxhp || 1), 0, 1) * 100),
      r2(A.sp), A.dir || 1, r2(A.aim), r2(A.rec), r2(A.rl === undefined ? -1 : A.rl), r2(A.mel === undefined ? -1 : A.mel), r2(A.bay === undefined ? -1 : A.bay), r2(A.prone), r2(A.thr === undefined ? -1 : A.thr), r2(A.crouch), r2(A.look), r2(A.hit), r2(A.atk === undefined ? -1 : A.atk), r2(A.cast)];
  }
  function recE(id, a) {
    const rp = a.rig.root.position;
    return [id, 2, r2(rp.x), r2(rp.y), r2(rp.z), r3(a.rig.root.rotation.y), r2(a.vx), r2(a.vz), flagsOf(a), Math.round(clamp(a.hp / a.maxhp, 0, 1) * 100),
      r2(a.alt), r2(a.swT === undefined ? -1 : a.swT), r2(a.thT === undefined ? -1 : a.thT), r2(a.castT === undefined ? -1 : a.castT), a.hasSword === false ? 0 : 1, r2(a.guard), r3(a.aimYaw === undefined ? a.yaw : a.aimYaw), r2(a.regen)];
  }
  const curWid = () => { try { return P.W[P.cur].id; } catch (e) { return 'carabina'; } };
  function myRec() { const r = recS(0, P, 0); r.push(curWid(), P.cls, P.special || ''); return r; }

  /* =========================== MARIONETAS (unidades controladas a distancia) =========================== */
  const modelId = w => w === 'mecanica' ? 'salmo' : (WP[w] ? w : 'carabina');
  function setGun(u, wid) {
    wid = modelId(wid); if (u.wid === wid && u.gms && u.gms[wid]) return;
    u.gms = u.gms || {}; for (const k in u.gms) u.gms[k].visible = false;
    if (!u.gms[wid]) { const m = gunModel(wid, hs(u.team)); u.rig.holder.add(m); u.gms[wid] = m; if (m.userData.bay) m.userData.bay.visible = true; }
    u.gms[wid].visible = true; u.rig.model = u.gms[wid]; u.muz = u.gms[wid].userData.muz; u.wid = wid;
  }
  function buildSoldierRig(u) {
    if (u.rig) rmFx(u.rig.root);
    u.rig = makeSoldier(u.cls, false, u.team); if (u.special) decorateHeavy(u.rig, u.special);
    scene.add(u.rig.root); u.gms = null; u.wid = null; setGun(u, u.wp || AWP[u.cls] || 'carabina'); u.anim = mkAnim(); u.rx = undefined;
  }
  /* info: [id, tipo, equipo(0 nosotros/1 ellos), clase o tipo, nombre, arma, escuadra, especial, élite, bajas, muertes, vidaMáx, humano] */
  function makePuppet(info, rec) {
    const [id, kind, tm, cls, name, wp, sq, special, elite, k, d, maxhp, human] = info, team = tm ? 'hell' : 'us', x = rec[2], z = rec[4];
    let u;
    if (kind === 1) {
      const rnd0 = Math.random; if (!elite) Math.random = () => 0.999;
      try { u = spawnDemon(cls, x, z, { bossAdd: true, elite: !!elite }); } finally { Math.random = rnd0; }
      if (!u) return null; u.bossAdd = false; u.elite = !!elite;
    } else if (kind === 2) {
      const pal = elite === 'paladin', C = pal ? ELC.pal : ELC.wit, M = pal ? buildPaladin() : buildWitch(); M.root.rotation.order = 'YXZ'; M.root.position.set(x, rec[3], z); scene.add(M.root);
      u = { team, cls: pal ? 'asalto' : 'explorador', name: name || (pal ? 'Paladín' : 'Bruja de Artillería'), elite, sq: sq || 0, x, y: H(x, z), z, yaw: rec[5], hp: maxhp, maxhp, r: C.r, h: C.h, rig: { root: M.root, parts: M }, anim: { hit: 0, dead: 0 }, alive: true, down: false, deadT: 0, vx: 0, vz: 0, vy: 0, big: pal, ph: 0, swT: -1, thT: -1, hasSword: true, regen: 0, alt: 0, castT: -1, guard: 0, aimYaw: rec[5], lastHit: 9, k: 0, d: 0 };
      unitsOf(team).push(u);
    } else {
      u = { team, cls, name, sq: sq || 0, x, y: rec[3], z, yaw: rec[5], hp: maxhp, maxhp, r: 0.45, h: 1.75, anim: mkAnim(), alive: true, down: false, downT: 0, deadT: 0, vx: 0, vz: 0, wp, special: special || null, heavy: !!special, lastHit: 9, k: 0, d: 0, mounted: false, horse: null };
      buildSoldierRig(u); unitsOf(team).push(u);
    }
    u.pup = true; u.nid = id; u.human = !!human; u.k = k || 0; u.d = d || 0; u.gun = { net: 1 };
    if (!(rec[8] & 1)) { u.alive = false; u.deadT = 0; if (u.human) { u.deadT = 99; u.rig.root.visible = false; } else if (!isEl(u)) { pickDeath(u); u.anim.dead = 0.0001; } }
    if (u.E) { u.maxhp = maxhp || u.maxhp; }
    return u;
  }
  function removePuppet(u) {
    const arr = u.E ? demons : unitsOf(u.team), i = arr.indexOf(u); if (i >= 0) arr.splice(i, 1);
    if (u.rig) { if (isEl(u)) scene.remove(u.rig.root); else rmFx(u.rig.root); }
    if (u.hz && u.hz.rig) rmFx(u.hz.rig.root);
    if (u.horse && u.horse.pup) { rmFx(u.horse.rig.root); NET.pHorses.delete(u.horse); }
    if (u.qm) { u.qm = null; MARKS.delete(u); }
  }
  /* aplica un registro recibido */
  function applyRec(u, r, now) {
    u.ns = { x: r[2], y: r[3], z: r[4], ry: r[5], vx: r[6], vz: r[7], t: now };
    const f = r[8], alive = !!(f & 1), down = !!(f & 2);
    u.hp = r[9] / 100 * u.maxhp;
    if (u.alive && !alive) {
      u.alive = false; u.down = false; u.deadT = 0;
      if (!isEl(u)) { pickDeath(u); u.anim.dead = 0.0001; u.anim.rg = null; }
      if (u.E) { u.mark.visible = false; if (u.aura) u.aura.visible = false; }
    } else if (!u.alive && alive) {
      u.alive = true; u.down = false; u.deadT = 0; u.rx = undefined;
      if (!isEl(u)) { u.anim = mkAnim(); } if (u.rig) u.rig.root.visible = true;
    }
    if (u.alive && !isEl(u)) {
      if (down && !u.down) { u.down = true; u.anim.dead = 0.0001; }
      else if (!down && u.down) { u.down = false; u.anim.dead = 0; u.anim.rise = 1; }
    }
    u.noRev = !!(f & 64); u.enraged = !!(f & 128); u.spot = (f & 32) ? 1 : 0; if (u.E) u.marked = u.spot;
    u.mountedNet = !!(f & 16);
    if (isEl(u)) { u.alt = r[10]; u.swT = r[11]; u.thT = r[12]; u.castT = r[13]; u.hasSword = !!r[14]; u.guard = r[15]; u.aimYaw = r[16]; u.regen = r[17]; return; }
    const A = u.anim; if (!(A.dead > 0)) { A.sit = !!(f & 4); A.sprint = !!(f & 8); }
    A.sp = r[10]; A.dir = r[11]; A.aim = r[12]; A.rec = Math.max(A.rec || 0, r[13]); A.rl = r[14]; A.mel = r[15]; A.bay = r[16]; A.prone = r[17]; A.thr = r[18]; A.crouch = r[19]; A.look = r[20]; A.hit = r[21]; A.atk = r[22]; A.cast = r[23];
    u.h = 1.75 - (A.crouch || 0) * 0.5 - (A.prone || 0) * 1.1;
    if (r.length > 24) { /* jugador humano: arma, clase y unidad especial */
      const cls = r[25], sp = r[26] || null;
      if (cls && (cls !== u.cls || sp !== (u.special || null))) { u.cls = cls; u.special = sp; u.heavy = !!sp; u.wp = r[24]; buildSoldierRig(u); }
      setGun(u, r[24]);
    }
  }
  function puppetHorse(u, on, dt, sp) {
    if (on && !u.horse) { const hell = hs(u.team), h = spawnHorse(u.x, u.z, !hell, hell); const i = horses.indexOf(h); if (i >= 0) horses.splice(i, 1); h.pup = true; NET.pHorses.add(h); u.horse = h; }
    else if (!on && u.horse) { rmFx(u.horse.rig.root); NET.pHorses.delete(u.horse); u.horse = null; }
    if (u.horse) { const h = u.horse; h.x = u.x; h.z = u.z; h.y = H(u.x, u.z); h.yaw = u.ryaw; h.anim.sp = sp; h.rig.root.position.set(h.x, h.y, h.z); h.rig.root.rotation.y = h.yaw; poseHorse(h, dt); }
  }
  /* un paso de simulación visual de una marioneta: interpolación + animación */
  function puppetTick(u, dt, now) { try { puppetTick_(u, dt, now); } catch (e) { if (!u._err) { u._err = 1; console.warn('marioneta', u.name || u.type, e); } } }
  function puppetTick_(u, dt, now) {
    const s = u.ns; if (!s) return;
    const age = Math.min(0.2, Math.max(0, (now - s.t) / 1000)), tx = s.x + s.vx * age, tz = s.z + s.vz * age;
    if (u.rx === undefined || Math.hypot(u.rx - tx, u.rz - tz) > 7) { u.rx = tx; u.rz = tz; u.ryy = s.y; u.ryaw = s.ry; }
    else { u.rx = damp(u.rx, tx, 13, dt); u.rz = damp(u.rz, tz, 13, dt); u.ryy = damp(u.ryy, s.y, 13, dt); u.ryaw += angDiff(u.ryaw, s.ry) * (1 - Math.exp(-15 * dt)); }
    u.x = u.rx; u.z = u.rz; u.vx = s.vx; u.vz = s.vz; u.yaw = u.ryaw; const sp = Math.hypot(s.vx, s.vz); u.moving = sp > 0.5; u.lastHit = (u.lastHit || 0) + dt;
    const ground = H(u.x, u.z);
    if (isEl(u)) {
      u.y = ground; const R = u.rig.root;
      if (!u.alive) { eliteDead(u, dt); return; }
      R.position.set(u.x, u.ryy, u.z); R.rotation.y = u.ryaw; if (u.anim.hit > 0) u.anim.hit -= dt;
      if (u.elite === 'paladin') palPose(u, dt, sp); else witchPose(u, dt, sp);
      return;
    }
    if (u.E) {
      u.y = ground; if (!u.alive) u.deadT += dt;
      if (u.hz) { u.hz.anim.sp = u.alive ? sp : 0; u.hz.rig.root.position.set(u.x, ground, u.z); u.hz.rig.root.rotation.y = u.ryaw; poseHorse(u.hz, dt); }
      u.rig.root.position.set(u.x, u.ryy, u.z); u.rig.root.rotation.y = u.ryaw; pose(u, dt); return;
    }
    /* soldado */
    const riding = u.mountedNet && u.alive && !u.down; u.mounted = riding;
    u.y = riding ? ground : u.ryy;
    puppetHorse(u, riding, dt, sp);
    if (!u.alive) { u.deadT += dt; if (u.deadT > 9 && u.human) { u.rig.root.visible = false; return; } }
    u.rig.root.position.set(u.x, u.ryy, u.z); u.rig.root.rotation.y = u.ryaw; u.rig.root.rotation.x = 0;
    pose(u, dt);
  }

  /* =========================== ANFITRIÓN =========================== */
  function nidOf(u) { if (u === P) return HOST_PID; if (u.nid === undefined) u.nid = ++NET.seq; return u.nid; }
  function hostPuppetFor(peer) {
    const u = { team: 'us', cls: 'asalto', name: peer.name, sq: 0, x: homeOf('us').x, y: 0, z: homeOf('us').z, yaw: Math.PI, hp: 100, maxhp: 100, r: 0.45, h: 1.75, anim: mkAnim(), alive: false, down: false, downT: 0, deadT: 99, vx: 0, vz: 0, wp: 'carabina', special: null, lastHit: 9, k: 0, d: 0, mounted: false, horse: null };
    buildSoldierRig(u); u.rig.root.visible = false; u.pup = true; u.human = true; u.net = peer.id; u.nid = pidOf(peer.id); u.gun = { net: 1 }; u.alive = false;
    allies.push(u); peer.pup = u; return u;
  }
  function hostDropPuppet(peer) { if (peer.pup) { removePuppet(peer.pup); peer.pup = null; } }
  function lobbyList() { return [NET.name + ' (anfitrión)', ...[...NET.peers.values()].map(p => p.name)]; }
  function hostMsg(from, m) {
    if (from === 0) { /* mensajes del servidor */
      if (m.t === 'created') { NET.code = m.code; NET.id = 0; openLobby(); }
      else if (m.t === 'peer') {
        const peer = { id: m.id, name: m.name, pup: null }; NET.peers.set(m.id, peer);
        toast(m.name + ' se ha unido a la sala', 3000, 'good'); AU.init && AU.click();
        if (NET.live) { hostPuppetFor(peer); NET.infoSent.clear(); sendTo(m.id, { t: 'start', cfg: NET.cfg, host: NET.name }); }
        bcast({ t: 'lobby', names: lobbyList() }); refreshLobby();
      } else if (m.t === 'leave') {
        const peer = NET.peers.get(m.id); if (!peer) return; NET.peers.delete(m.id); hostDropPuppet(peer); delete NET.fo[m.id];
        toast(peer.name + ' ha salido de la sala', 3000, 'bad'); bcast({ t: 'lobby', names: lobbyList() }); refreshLobby();
      } else if (m.t === 'error') lobbyError(m.msg);
      return;
    }
    const peer = NET.peers.get(from); if (!peer) return;
    if (m.t === 'st') {
      const u = peer.pup; if (!u || !NET.live) return; const now = performance.now();
      const i = m.i; if (i) { u.k = i[0]; u.d = i[1]; if (i[2]) u.maxhp = i[2]; }
      applyRec(u, m.r, now);
      if (m.fx && m.fx.length) { replayFx(m.fx, u); (NET.fo[from] = NET.fo[from] || []).push(...m.fx.slice(0, 30)); }
    } else if (m.t === 'hit') hostHit(peer, m);
    else if (m.t === 'rev') { const v = findEnt(m.id); if (v && peer.pup) revive(v, peer.pup); }
    else if (m.t === 'die') {
      const u = peer.pup; countDeath('us'); if (u) { u.d = (u.d || 0) + 1; }
      const kl = m.k && findEnt(m.k); if (kl && kl !== P) kl.k = (kl.k || 0) + 1;
      feed(`☠ <b>${peer.name}</b>${kl && kl.name ? ' <i>(' + kl.name + ')</i>' : ''}`);
    } else if (m.t === 'ord') { /* petición de un jugador: avisar al anfitrión */ toast(peer.name + ': ' + m.txt, 2200); }
  }
  function findEnt(id) {
    if (id === HOST_PID) return P;
    if (NET.byId.has(id)) { const u = NET.byId.get(id); if (u && (allies.includes(u) || foes.includes(u) || demons.includes(u))) return u; }
    const u = [...allies, ...foes, ...demons].find(q => q.nid === id); if (u) NET.byId.set(id, u); return u || null;
  }
  function hostHit(peer, m) {
    const ent = findEnt(m.id), pup = peer.pup; if (!ent || !pup || ent === P || ent.team === 'us' || ent.pup) return;
    if (!ent.alive) return; const up0 = !ent.down;
    NET.feedSkip = peer.id;
    try {
      if (ent.E) hurtDemon(ent, m.a, { byP: false, src: peer.name, head: !!m.h, burn: !!m.b, melee: !!m.m, expl: !!m.e });
      else { if (m.b) { ent.burnT = 4; ent.burnBy = pup; } hurtFriend(ent, m.a, { x: m.x, z: m.z, expl: !!m.e }, !!m.g, pup); }
    } finally { NET.feedSkip = -1; }
    if (!ent.alive || (up0 && ent.down)) {
      if (ent.E && !ent.alive) pup.k = (pup.k || 0) + 1;
      sendTo(peer.id, { t: 'kill', n: ent.E ? ent.E.n : ent.name, dn: ent.alive ? 1 : 0, h: m.h ? 1 : 0 });
    }
  }
  function hostSnapshot() {
    const e = [], info = [], add = (id, arr) => { if (!NET.infoSent.has(id)) { NET.infoSent.add(id); info.push(arr); } };
    NET.byId.clear();
    if (P.rig) { const r = recS(HOST_PID, P, 0); r.push(curWid(), P.cls, P.special || ''); e.push(r); add(HOST_PID, [HOST_PID, 0, 0, P.cls, NET.name, curWid(), 0, P.special || '', 0, P.k || 0, P.d || 0, Math.round(P.maxhp), 1]); }
    const soldiers = (arr, tm) => arr.forEach(u => {
      if (!u.rig) return; const id = nidOf(u); NET.byId.set(id, u);
      if (u.elite) { e.push(recE(id, u)); add(id, [id, 2, tm, u.cls, u.name, '', u.sq, '', u.elite, u.k || 0, u.d || 0, Math.round(u.maxhp), 0]); }
      else { const r = recS(id, u, 0); if (u.human) r.push(u.wid || u.wp, u.cls, u.special || ''); e.push(r); add(id, [id, 0, tm, u.cls, u.name, u.wp || AWP[u.cls], u.sq, u.special || '', 0, u.k || 0, u.d || 0, Math.round(u.maxhp), u.human ? 1 : 0]); }
    });
    soldiers(allies, 0); soldiers(foes, 1);
    demons.forEach(d => { if (!d.rig) return; const id = nidOf(d); NET.byId.set(id, d); e.push(recS(id, d, 1)); add(id, [id, 1, 1, d.type, d.E.n, '', 0, '', d.elite ? 1 : 0, 0, 0, Math.round(d.maxhp), 0]); });
    const snap = { t: 's', tm: r2(G.time), tl: r2(G.timeLeft), su: G.scoreU, sh: G.scoreH, sl: G.scoreLimit, kl: G.killLimit, bo: G.boss ? 1 : 0, eu: r2(EV.m.us), eh: r2(EV.m.hell),
      fl: FLAGS.map(f => [r3(f.prog), f.owner, f.net, f.contested ? 1 : 0]), e, fx: NET.fx, fo: NET.fo };
    if (info.length) snap.i = info;
    bcast(snap); NET.fx = []; NET.fo = {};
  }
  function hostTick(dt, now) {
    /* marionetas de los jugadores remotos */
    NET.peers.forEach(p => { if (p.pup) { if (p.pup.ns && now - p.pup.ns.t > 20000 && p.pup.alive) { p.pup.alive = false; p.pup.rig.root.visible = false; } } });
    NET.tSnap += dt; if (NET.tSnap >= SNAP_DT) { NET.tSnap = 0; hostSnapshot(); }
    NET.tInfo += dt; if (NET.tInfo > 2) { NET.tInfo = 0; NET.infoSent.clear(); }
  }
  function hostStart() {
    NET.cfg = { mode: SEL.mode, size: SEL.size, fac: SEL.fac, diff: SEL.diff };
    applyFaction(SEL.fac); _resetGame(SEL.mode, SEL.size);
    NET.peers.forEach(p => hostPuppetFor(p)); NET.infoSent.clear(); NET.fx = []; NET.fo = {};
    NET.live = true; bcast({ t: 'start', cfg: NET.cfg, host: NET.name });
    openMenu('start');
  }

  /* =========================== JUGADOR INVITADO (cliente) =========================== */
  function clientMsg(m) {
    if (m.t === 'joined') { NET.id = m.id; NET.code = m.code; NET.hostName = m.host; openLobby(); }
    else if (m.t === 'error') { lobbyError(m.msg); netReset(); }
    else if (m.t === 'lobby') { NET.lobby = m.names; refreshLobby(); }
    else if (m.t === 'hostgone') { toast('El anfitrión ha cerrado la sala', 5000, 'bad'); netReset(); safeExitToMain(); }
    else if (m.t === 'start') clientStart(m.cfg, m.host);
    else if (m.t === 's') { if (NET.live) clientSnap(m); }
    else if (m.t === 'dmg') clientDamage(m);
    else if (m.t === 'kill') { hitMark(true); AU.kill(); if (!m.dn) { P.k = (P.k || 0) + 1; P.kills = (P.kills || 0) + 1; G.kills++; } _feed(`<b>Tú</b> ${m.dn ? '✚' : '⚔'} ${m.n}${m.h ? ' <i>(cabeza)</i>' : ''}`); }
    else if (m.t === 'revived') { if (P.alive && P.down) _revive(P, { name: m.by }); }
    else if (m.t === 'fd') { if (m.o !== NET.id) _feed(m.h); }
    else if (m.t === 'bn') { _evBanner(m.a[0], m.a[1], m.a[2]); }
    else if (m.t === 'toast') toast(m.txt, m.ms || 3000, m.c || '');
    else if (m.t === 'end') { NET.live = false; endGame(!!m.w, m.y); }
    else if (m.t === 'tolobby') { if (G.state === 'end' || $('#menu').classList.contains('netlobby')) openLobby(); }
  }
  function clientStart(cfg, host) {
    NET.cfg = cfg; NET.hostName = host || NET.hostName; NET.info = new Map();
    SEL.mode = cfg.mode; SEL.size = cfg.size; SEL.fac = cfg.fac; SEL.diff = cfg.diff; applyFaction(cfg.fac);
    NET.ents.forEach(u => removePuppet(u)); NET.ents.clear(); removePuppetHorses();
    _resetGame(cfg.mode, cfg.size);
    /* sin bots propios: todo lo que se ve del campo de batalla llega del anfitrión */
    [...allies, ...foes].forEach(u => { if (u.rig) rmFx(u.rig.root); }); horses.forEach(h => rmFx(h.rig.root));
    allies.length = 0; foes.length = 0; horses.length = 0; RQ.length = 0; SQUADS.forEach(s => { s.members.length = 0; s.order = null; });
    deploys.forEach(d => { if (d.type === 'azufre') d.tick = 1e12; }); /* el daño del azufre lo calcula el anfitrión */
    NET.flagsInit = false; NET.live = true; NET.fx = [];
    openMenu('start');
  }
  function clientSnap(m) {
    const now = performance.now();
    G.time = m.tm; G.timeLeft = m.tl; G.scoreU = m.su; G.scoreH = m.sh; G.scoreLimit = m.sl; G.killLimit = m.kl; G.boss = !!m.bo; EV.m.us = m.eu; EV.m.hell = m.eh;
    if (m.fl) m.fl.forEach((a, i) => { const f = FLAGS[i]; if (!f) return; const o = a[1];
      if (NET.flagsInit && f.owner !== o) { if (o === 1) { toast(`${f.n} capturado`, 3000, 'good'); AU.obj(true); } else if (o === -1) { toast(`${f.n} cae en manos de ${FN('hell').n}`, 3000, 'bad'); AU.obj(false); } }
      f.prog = a[0]; f.owner = o; f.net = a[2]; f.contested = !!a[3]; });
    NET.flagsInit = true;
    if (m.i) m.i.forEach(inf => { NET.info = NET.info || new Map(); NET.info.set(inf[0], inf); const u = NET.ents.get(inf[0]); if (u) { u.k = inf[9]; u.d = inf[10]; if (u.E || u.elite) u.maxhp = inf[11] || u.maxhp; } });
    const seen = new Set(), me = pidOf(NET.id);
    for (const r of m.e) {
      const id = r[0]; if (id === me) continue; seen.add(id);
      let u = NET.ents.get(id);
      if (!u) { const inf = NET.info && NET.info.get(id); if (!inf) continue; u = makePuppet(inf, r); if (!u) continue; NET.ents.set(id, u); }
      applyRec(u, r, now);
    }
    NET.ents.forEach((u, id) => { if (!seen.has(id)) { removePuppet(u); NET.ents.delete(id); } });
    if (m.fx && m.fx.length) replayFx(m.fx);
    if (m.fo) for (const k in m.fo) if (+k !== NET.id) replayFx(m.fo[k]);
  }
  function clientDamage(m) {
    if (!P.alive) return;
    if (m.k) P.lastAtkNid = m.k;
    const from = m.x !== undefined && m.x !== null ? { x: m.x, z: m.z, expl: !!m.e } : null;
    _hurtFriend(P, m.a, from, !!m.g, null);
  }
  function clientTick(dt, now) {
    NET.tSend += dt;
    if (NET.tSend >= SEND_DT && P.rig) {
      NET.tSend = 0;
      toHost({ t: 'st', r: myRec(), i: [P.k || 0, P.d || 0, Math.round(P.maxhp)], fx: NET.fx.length ? NET.fx : undefined }); NET.fx = [];
    }
    if (now - NET.lastRx > 10000 && NET.live) { NET.lastRx = now; toast('Sin noticias del anfitrión… (¿ha minimizado el juego?)', 2500, 'bad'); }
  }
  /* mundo del invitado: solo marionetas + sus propias granadas y desplegables */
  function clientWorld(dt, now) {
    G.time += dt; G.timeLeft -= dt;
    NET.ents.forEach(u => puppetTick(u, dt, now));
    updateNades(dt); updateDeploys(dt); updatePickups(dt); updateMarks(dt); updateOrderFx(dt); NET.updateOrbs(dt);
  }

  /* =========================== EFECTOS COMPARTIDOS (disparos, explosiones) =========================== */
  const capturing = () => NET.live && !NET.replay && NET.fx.length < MAX_FX;
  const _tracer = tracer, _muzzle = muzzleFlash, _expl = explosionFx, _impW = impactWorld, _impF = impactFlesh, _shot = AU.shot.bind(AU);
  tracer = function (a, b, color, w) { _tracer(a, b, color, w); if (capturing()) NET.fx.push(['t', r2(a.x), r2(a.y), r2(a.z), r2(b.x), r2(b.y), r2(b.z), color || 0xfff2c0]); };
  muzzleFlash = function (pos, col, size, dir, shell) { _muzzle(pos, col, size, dir, shell); if (capturing()) NET.fx.push(['m', r2(pos.x), r2(pos.y), r2(pos.z), col || 0xffb060, r2(size || 0.7), dir ? [r2(dir.x), r2(dir.y), r2(dir.z)] : 0, '']); };
  AU.shot = function (k, dist) { _shot(k, dist); if (NET.live && !NET.replay) { const l = NET.fx[NET.fx.length - 1]; if (l && l[0] === 'm' && !l[7]) l[7] = k || 'rifle'; } };
  explosionFx = function (x, y, z, r) { _expl(x, y, z, r); if (capturing()) NET.fx.push(['x', r2(x), r2(y), r2(z), r2(r)]); };
  impactWorld = function (x, y, z, n) { _impW(x, y, z, n); if (capturing() && NET.fx.length < MAX_FX - 20) NET.fx.push(['w', r2(x), r2(y), r2(z), n || 1]); };
  impactFlesh = function (x, y, z, n, col) { _impF(x, y, z, n, col); if (capturing() && NET.fx.length < MAX_FX - 20) NET.fx.push(['f', r2(x), r2(y), r2(z), n || 1, col || 0x4a0a08]); };
  /* bolas de fuego de los demonios: en el invitado solo se dibujan (el daño lo calcula el anfitrión) */
  const _fireOrb = fireOrb; NET.orbs = [];
  fireOrb = function (ox, oy, oz, vx, vy, vz, dmg, big) { _fireOrb(ox, oy, oz, vx, vy, vz, dmg, big); if (capturing()) NET.fx.push(['o', r2(ox), r2(oy), r2(oz), r2(vx), r2(vy), r2(vz), big ? 1 : 0]); };
  function orbVisual(e) { const m = new THREE.Mesh(SPH(e[7] ? 0.34 : 0.22, 8, 6), glow(e[7] ? 0xff3a10 : 0xff6a1a)); m.position.set(e[1], e[2], e[3]); scene.add(m); NET.orbs.push({ m, x: e[1], y: e[2], z: e[3], vx: e[4], vy: e[5], vz: e[6], t: 4 }); }
  function updateOrbs(dt) {
    for (let i = NET.orbs.length - 1; i >= 0; i--) { const o = NET.orbs[i]; o.t -= dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.m.position.set(o.x, o.y, o.z); sparks.emit(o.x, o.y, o.z, rnd(-.3, .3), rnd(-.3, .3), rnd(-.3, .3), 0.35, 0.18, 0xff7a20);
      let hit = o.t <= 0 || pointBlocked(o.x, o.y, o.z); if (!hit && P.alive && Math.abs(o.y - P.y - 1) < 1.2 && hyp(o.x, o.z, P.x, P.z) < 0.85) hit = true;
      if (hit) { for (let k = 0; k < 12; k++) sparks.emit(o.x, o.y, o.z, rnd(-3, 3), rnd(0, 4), rnd(-3, 3), 0.5, 0.2, 0xff8a2a, 8); scene.remove(o.m); NET.orbs.splice(i, 1); } }
  }
  NET.updateOrbs = updateOrbs;
  const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vd = new THREE.Vector3();
  function replayFx(list, src) {
    NET.replay = true;
    const cx = camera.position.x, cz = camera.position.z;
    try {
      for (const e of list) {
        const d = Math.hypot(e[1] - cx, e[3] - cz); if (d > 170) continue;
        if (e[0] === 't') { _va.set(e[1], e[2], e[3]); _vb.set(e[4], e[5], e[6]); _tracer(_va, _vb, e[7]); }
        else if (e[0] === 'm') { _va.set(e[1], e[2], e[3]); if (e[6]) _vd.set(e[6][0], e[6][1], e[6][2]); _muzzle(_va, e[4], e[5], e[6] ? _vd : null, false); if (e[7]) _shot(e[7], hyp(e[1], e[3], P.x, P.z)); if (src) { src.lastShot = G.time; noiseAt(src.x, src.z, e[7] === 'sniper' ? 170 : 115, 'us'); } }
        else if (e[0] === 'x') { _expl(e[1], e[2], e[3], e[4]); AU.boom(hyp(e[1], e[3], P.x, P.z), e[4] > 8 ? 1.3 : 1); const d0 = hyp(e[1], e[3], P.x, P.z); G.shake = Math.min(1.2, G.shake + Math.max(0, 1 - d0 / (e[4] * 4)) * 0.9); }
        else if (e[0] === 'o') orbVisual(e);
        else if (e[0] === 'w') _impW(e[1], e[2], e[3], e[4]);
        else if (e[0] === 'f') _impF(e[1], e[2], e[3], e[4], e[5]);
      }
    } catch (err) { console.warn(err); }
    NET.replay = false;
  }

  /* =========================== DAÑO, REANIMACIÓN, MUERTE =========================== */
  const _hurtFriend = hurtFriend, _hurtDemon = hurtDemon, _revive = revive, _playerDie = playerDie, _feed = feed, _evBanner = evBanner, _endGame = endGame,
    _resetGame = resetGame, _leaveMatch = leaveMatch, _leaveToMenu = leaveToMenu, _tdCandidate = tdCandidate, _tdVictimOk = tdVictimOk, _openMain = openMain;
  hurtFriend = function (u, amt, from, gas, killer) {
    if (NET.live && u && u !== P && u.pup) {
      if (NET.role === 'host') {
        if (!u.alive || !u.net) return;
        { const D = DF(); if (D !== DIFFS.normal && from && from.team === 'hell') amt *= D.dmg; }
        const kid = killer && killer !== P ? nidOf(killer) : (killer === P ? HOST_PID : 0);
        sendTo(u.net, { t: 'dmg', a: r2(amt), x: from && from.x !== undefined ? r2(from.x) : null, z: from && from.z !== undefined ? r2(from.z) : null, e: from && from.expl ? 1 : 0, g: gas ? 1 : 0, k: kid });
        u.lastHit = 0; return;
      }
      /* invitado: solo se envían los daños que causa este jugador; el resto lo calcula el anfitrión */
      if (u.alive && u.team !== 'us' && (killer === P || from === P)) { toHost({ t: 'hit', id: u.nid, a: r2(amt), x: r2(P.x), z: r2(P.z), e: from && from.expl ? 1 : 0, g: gas ? 1 : 0, b: u.burnT > 0 && u.burnBy === P ? 1 : 0 }); u.anim.hit = 0.2; }
      u.burnT = 0;
      return;
    }
    return _hurtFriend(u, amt, from, gas, killer);
  };
  hurtDemon = function (d, amt, o = {}) {
    if (NET.live && NET.role === 'client' && d && d.pup) {
      if (d.alive && o.byP) { toHost({ t: 'hit', id: d.nid, a: r2(amt), h: o.head ? 1 : 0, b: o.burn ? 1 : 0, m: o.melee ? 1 : 0, e: o.expl ? 1 : 0 }); d.anim.hit = 0.25; }
      return;
    }
    return _hurtDemon(d, amt, o);
  };
  revive = function (u, by) {
    if (NET.live && u && u !== P && u.pup) {
      if (NET.role === 'host') { if (u.net && u.down) { sendTo(u.net, { t: 'revived', by: by ? (by === P ? NET.name : by.name) : '' }); u.down = false; if (by && by !== P && by.team === 'us') _feed(`✚ <b>${by.name}</b> reanima a ${u.name}`); if (by === P) { G.revives = (G.revives || 0) + 1; P.score = (P.score || 0) + 50; toast('REANIMADO +50 · ' + u.name, 1800, 'good'); AU.heal(); } } return; }
      if (by === P && u.down) { toHost({ t: 'rev', id: u.nid }); toast('REANIMADO +50 · ' + u.name, 1800, 'good'); AU.heal(); G.revives = (G.revives || 0) + 1; }
      return;
    }
    return _revive(u, by);
  };
  playerDie = function () { _playerDie(); if (NET.live && NET.role === 'client') toHost({ t: 'die', k: P.lastAtkNid || 0 }); P.lastAtkNid = 0; };
  feed = function (html) { _feed(html); if (NET.live && NET.role === 'host') bcast({ t: 'fd', h: String(html).replace(/<b>Tú<\/b>/g, '<b>' + NET.name + '</b>'), o: NET.feedSkip }); };
  evBanner = function (a, b, c) { _evBanner(a, b, c); if (NET.live && NET.role === 'host') bcast({ t: 'bn', a: [a, b, c] }); };
  tdCandidate = function () { if (NET.live && NET.role === 'client') return null; return _tdCandidate(); };
  tdVictimOk = function (v) { if (v && v.pup) return false; return _tdVictimOk(v); };
  endGame = function (win, why) {
    if (NET.live && NET.role === 'client') return; /* el final lo decide el anfitrión */
    const wasLive = NET.live && NET.role === 'host';
    if (wasLive) { bcast({ t: 'end', w: win ? 1 : 0, y: why }); NET.live = false; }
    _endGame(win, why);
    if (NET.role) { const b = $('#again'); if (b) { b.textContent = 'Volver a la sala'; b.onclick = () => { removePuppetHorses(); _resetGame(SEL.mode, SEL.size); G.state = 'menu'; openLobby(); if (NET.role === 'host') bcast({ t: 'tolobby' }); }; } }
  };
  resetGame = function (mode, size) { removePuppetHorses(); NET.ents.forEach(u => removePuppet(u)); NET.ents.clear(); return _resetGame(mode, size); };
  leaveMatch = function (toExit) { if (NET.role) { netReset(); } return _leaveMatch(toExit); };
  leaveToMenu = function (mode) { if (NET.role && (mode === 'dead' || mode === 'start')) { netReset(); removePuppetHorses(); _resetGame(SEL.mode, SEL.size); G.state = 'menu'; CUST.on = false; clearInterval(DM.timer); openMain(); return; } return _leaveToMenu(mode); };

  /* =========================== BUCLE PRINCIPAL (sustituye a frame) =========================== */
  function hostWorld(dt, now) {
    for (let i = allies.length - 1; i >= 0; i--) { const a = allies[i]; if (a.pup) { puppetTick(a, dt, now); continue; } if (updateAlly(a, dt)) allies.splice(i, 1); }
    for (let i = foes.length - 1; i >= 0; i--) if (updateAlly(foes[i], dt)) { removeFromSquad(foes[i]); foes.splice(i, 1); }
    for (let i = demons.length - 1; i >= 0; i--) if (updateDemon(demons[i], dt)) demons.splice(i, 1);
    updateEliteFx(dt);
    horses.forEach(h => updateHorse(h, dt)); cullHorses(); updateProjs(dt); updateNades(dt); updateDeploys(dt); updatePickups(dt); updateMatch(dt);
  }
  frame = function (now) {
    requestAnimationFrame(frame);
    qualityTick(now - frame.last);
    const dt = clamp((now - frame.last) / 1000, 0, 0.05); frame.last = now;
    const live = NET.live, client = live && NET.role === 'client';
    if (G.paused && !live) { renderer.render(scene, camera); return; }
    if (CUST.on) {
      if (live) { NAVB.n = 4; if (client) clientWorld(dt, now); else hostWorld(dt, now); if (client) clientTick(dt, now); else hostTick(dt, now); }
      updateCust(dt); renderer.render(CUST.scene, CUST.cam); return;
    }
    NAVB.n = 4;
    if (G.state === 'play' && !G.paused) { updateWheel(); updateRevive(dt); updatePlayer(dt); }
    else if (G.state === 'play') { if (P.rig) pose(P, dt); }
    else if (G.state === 'dead') { pose(P, dt); P.deadT += dt; }
    if (client) clientWorld(dt, now);
    else if (G.state === 'play' || G.state === 'dead' || (live && G.state === 'menu')) hostWorld(dt, now);
    if (live) { if (client) clientTick(dt, now); else hostTick(dt, now); }
    fxUpdate(dt); updateCamera(dt); detailLOD(dt);
    const fp = (G.state === 'menu') ? { x: 0, z: 70 } : P; moon.target.position.set(fp.x, 0, fp.z); moon.position.set(fp.x + MOON_OFF.x, MOON_OFF.y, fp.z + MOON_OFF.z);
    scene.userData.sky.position.copy(camera.position);
    updateWorld(dt, camera.position.x, camera.position.y, camera.position.z);
    updateHud(dt);
    renderer.render(scene, camera);
  };
  frame.last = performance.now();

  /* =========================== MENÚS: EN LÍNEA =========================== */
  const css = document.createElement('style');
  css.textContent = `
  .netbox{max-width:760px;display:flex;flex-direction:column;gap:14px;font:600 18px var(--f-hud,'Barlow Condensed'),sans-serif;color:#f2efe6}
  .netbox label{display:flex;flex-direction:column;gap:6px;letter-spacing:.08em;font-size:14px;opacity:.9}
  .netbox input{all:unset;box-sizing:border-box;background:rgba(10,12,16,.82);border-bottom:2px solid var(--brass,#c2a15c);padding:10px 12px;font:600 22px 'Barlow Condensed',sans-serif;color:#f6eedb;letter-spacing:.04em}
  .netbox input#n-code{text-transform:uppercase;letter-spacing:.3em;max-width:200px;text-align:center}
  .netrow{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end}
  .netbtn{all:unset;cursor:pointer;background:rgba(10,12,16,.82);border-bottom:2px solid var(--brass,#c2a15c);padding:12px 22px;font:600 21px 'Barlow Condensed',sans-serif;letter-spacing:.08em;color:#f6eedb}
  .netbtn:hover,.netbtn:focus-visible{background:var(--blood,#7a1d18)}
  .netbtn.main{background:var(--bone,#e8dcc0);color:#120d0a}
  .neterr{color:#ff8a78;min-height:22px;font-size:17px}
  .netcode{font:400 clamp(54px,9vw,96px) 'Pirata One','Cinzel',serif;letter-spacing:.18em;color:#f6eedb;line-height:1}
  .netplayers{display:flex;flex-direction:column;gap:6px;font-size:22px}.netplayers span::before{content:"✚ ";color:var(--brass,#c2a15c)}
  .nethint{font-size:15px;opacity:.75;font-weight:500;line-height:1.35}
  #menu.netlobby .bfbot{pointer-events:none}#menu.netlobby .bfbot>*{pointer-events:auto}
  #menu.netlobby .bfbody{max-height:calc(100vh - 140px);overflow-y:auto}
  @media (max-height:560px){.netbox{gap:8px;font-size:15px}.netbox label{font-size:12px;gap:3px}.netbox input{padding:6px 10px;font-size:18px}.netbtn{padding:8px 16px;font-size:18px}.netcode{font-size:46px}#menu.netlobby .bfbody{padding-top:1.5vh;max-height:calc(100vh - 110px)}#menu.netlobby .greet{font-size:19px;margin-bottom:1vh}.nethint{font-size:13px}.netplayers{font-size:18px}#menu.netlobby .setrow .seg{font-size:15px;padding:4px 9px}}
  #netbadge{position:fixed;bottom:4px;left:50%;transform:translateX(-50%);z-index:60;font:600 13px 'Barlow Condensed',sans-serif;color:#e8e0cc;background:rgba(8,10,14,.6);padding:3px 8px;border-radius:3px;pointer-events:none;letter-spacing:.06em;display:none}`;
  document.head.appendChild(css);
  const badge = document.createElement('div'); badge.id = 'netbadge'; document.body.appendChild(badge);
  setInterval(() => { badge.style.display = NET.role ? 'block' : 'none'; if (NET.role) badge.textContent = `EN LÍNEA · SALA ${NET.code} · ${NET.role === 'host' ? 1 + NET.peers.size : NET.ents.size ? [...NET.ents.values()].filter(u => u.human).length + 1 : '?'} jugadores`; }, 1000);
  const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  function openNet(errMsg) {
    const el = bfShell('home', `<h2 class="greet">Jugar en línea con amigos y familia (hasta 3, todos en el mismo bando)</h2>
    <div class="netbox">
      <label>TU NOMBRE<input id="n-name" maxlength="16" value="${esc(NET.name)}"></label>
      <label>SERVIDOR<input id="n-srv" placeholder="https://tu-servidor.onrender.com" value="${esc(NET.server)}"></label>
      <div class="netrow"><button class="netbtn main" id="n-create">Crear sala</button><span style="opacity:.6;padding:0 6px 12px">o</span>
        <label>CÓDIGO DE SALA<input id="n-code" maxlength="4" placeholder="ABCD"></label><button class="netbtn" id="n-join">Unirse</button></div>
      <div class="neterr" id="n-err">${esc(errMsg || '')}</div>
      <div class="nethint">Quien crea la sala es el anfitrión: su equipo simula la batalla, así que conviene que sea el PC. Pasa el código de 4 letras a los demás para que se unan.</div>
    </div>`, `<div class="bfbot"><button class="tb2" id="n-back">‹ Atrás</button></div>`);
    el.classList.add('netlobby');
    const save = () => { NET.name = ($('#n-name').value || 'Soldado').trim().slice(0, 16) || 'Soldado'; LS('hf_name', NET.name); const s = $('#n-srv').value.trim(); if (s !== NET.server) { NET.server = s; LS('hf_srv', s); } P.name = NET.name; };
    const busy = (t) => { $('#n-err').style.color = '#e8e0cc'; $('#n-err').textContent = t; };
    $('#n-create').onclick = () => { save(); if (!NET.server) return lobbyError('Escribe la dirección del servidor'); AU.init(); busy('Conectando…'); NET.role = 'host'; connect(() => wsSend(JSON.stringify({ t: 'create', name: NET.name })), msg => { netReset(); lobbyError(msg); }); };
    $('#n-join').onclick = () => { save(); const code = $('#n-code').value.trim().toUpperCase(); if (!NET.server) return lobbyError('Escribe la dirección del servidor'); if (code.length !== 4) return lobbyError('El código tiene 4 letras'); AU.init(); busy('Conectando…'); NET.role = 'client'; connect(() => wsSend(JSON.stringify({ t: 'join', code, name: NET.name })), msg => { netReset(); lobbyError(msg); }); };
    $('#n-code').onkeydown = e => { if (e.key === 'Enter') $('#n-join').click(); };
    $('#n-back').onclick = () => { netReset(); openMain(); };
  }
  function lobbyError(msg) { const e = $('#n-err'); if (e) { e.style.color = ''; e.textContent = msg; } else openNet(msg); }
  function openLobby() {
    G.state = 'menu'; P.name = NET.name;
    const host = NET.role === 'host', fn = k => k === 'fieles' ? 'Los Fieles' : 'Los Condenados';
    const names = host ? lobbyList() : (NET.lobby.length ? NET.lobby : [NET.hostName + ' (anfitrión)', NET.name]);
    const opts = host ? `<div class="setrow" style="margin-top:6px"><span>MODO</span>${['conquest', 'tdm'].map(k => `<button class="seg ${SEL.mode === k ? 'on' : ''}" data-m="${k}">${k === 'conquest' ? 'Conquista' : 'Combate por equipos'}</button>`).join('')}
      <span style="margin-left:14px">TAMAÑO</span>${[8, 16].map(z => `<button class="seg ${SEL.size === z ? 'on' : ''}" data-z="${z}">${z} vs ${z}</button>`).join('')}</div>
      <div class="setrow" style="margin-top:6px"><span>DIFICULTAD</span>${Object.entries(DIFFS).map(([k, v]) => `<button class="seg ${SEL.diff === k ? 'on' : ''}" data-d="${k}">${v.n}</button>`).join('')}
      <span style="margin-left:14px">BANDO</span>${['fieles', 'condenados'].map(k => `<button class="seg ${SEL.fac === k ? 'on' : ''}" data-f="${k}">${fn(k)}</button>`).join('')}</div>` : '';
    const el = bfShell('home', `<h2 class="greet">${host ? 'Sala creada · pasa este código a tus amigos' : 'Dentro de la sala · esperando al anfitrión'}</h2>
      <div class="netbox"><div class="netcode">${esc(NET.code)}</div>
      <div class="netplayers" id="n-pl">${names.map(n => `<span>${esc(n)}</span>`).join('')}</div>${opts}
      ${host ? '<div class="netrow"><button class="netbtn" id="n-share">Compartir código</button></div>' : ''}
      <div class="nethint">${host ? 'Cuando estéis todos, pulsa Iniciar. Quien entre después se incorpora a la batalla en curso.' : 'La partida empezará cuando el anfitrión pulse Iniciar.'}</div><div class="neterr" id="n-err"></div></div>`,
      `<div class="bfbot"><button class="tb2" id="n-leave">‹ Salir de la sala</button>${host ? '<button class="go3" id="n-start">Iniciar partida</button>' : ''}</div>`);
    el.classList.add('netlobby');
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { SEL.mode = b.dataset.m; openLobby(); });
    el.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { SEL.size = +b.dataset.z; openLobby(); });
    el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { SEL.diff = b.dataset.d; openLobby(); });
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { SEL.fac = b.dataset.f; applyFaction(SEL.fac); openLobby(); });
    $('#n-leave').onclick = () => { netReset(); openMain(); };
    if (host) $('#n-start').onclick = () => { AU.init(); hostStart(); };
    if (host) $('#n-share').onclick = async () => {
      const txt = `¡Vamos a jugar HELLFRONT! Abre el juego → En línea → escribe el código ${NET.code} y pulsa Unirse.`;
      try { if (navigator.share) { await navigator.share({ title: 'HELLFRONT', text: txt }); return; } } catch (e) {}
      try { await navigator.clipboard.writeText(txt); toast('Mensaje copiado: pégalo en WhatsApp', 2500, 'good'); } catch (e) { toast('Código: ' + NET.code, 4000); }
    };
  }
  function refreshLobby() {
    const pl = $('#n-pl'); if (!pl) return;
    const names = NET.role === 'host' ? lobbyList() : NET.lobby; pl.innerHTML = names.map(n => `<span>${esc(n)}</span>`).join('');
  }
  /* botón «En línea» en el menú principal */
  openMain = function () {
    if (NET.role && !NET.live) { /* volvió al menú desde una sala */ }
    _openMain();
    const tiles = document.querySelector('#menu .tiles'); if (!tiles) return;
    const b = document.createElement('div'); b.innerHTML = tile('tdm', 'En línea', 'Crea una sala o únete con un código. Hasta 3 jugadores contra la IA.', false, 'id="h-net"');
    const t = b.firstChild; tiles.insertBefore(t, tiles.children[1]); t.onclick = () => openNet();
  };
  /* reabrir el menú principal ya mostrado para que aparezca el botón */
  if (G.state === 'menu' && $('#menu').classList.contains('bf')) openMain();

  /* en partida en línea la pausa no detiene la batalla: se avisa */
  const _setPaused = setPaused;
  setPaused = function (on) { _setPaused(on); if (on && NET.live) { const h = document.querySelector('#pause .pbox h2'); if (h) h.insertAdjacentHTML('afterend', '<p class="sub" style="font-size:13px;margin:4px 0 0;color:#ffb347">Partida en línea: la batalla sigue mientras estás en pausa</p>'); } };
  window.addEventListener('beforeunload', () => { if (NET.ws) try { NET.ws.close(); } catch (e) {} });
})();
