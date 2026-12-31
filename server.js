/* HELLFRONT · servidor de salas para jugar con amigos y familia (hasta 3 jugadores por sala).
   - Sirve el juego (carpeta public/) por HTTP.
   - Reenvía mensajes por WebSocket: el anfitrión (quien crea la sala) simula la batalla
     y los demás jugadores le mandan su estado. El servidor no simula nada: solo reparte.
   Uso:  npm install   y luego   npm start      (puerto 3000 o el de la variable PORT) */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 3;
const ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css', '.ico': 'image/x-icon' };

/* Los archivos de texto se envían comprimidos (el juego pesa bastante menos al descargarlo) y con huella (ETag):
   si no ha cambiado desde la última visita, el navegador no lo vuelve a bajar. Se comprimen una vez y se guardan en memoria. */
const ZIP = /\.(html|js|css|json|webmanifest|svg)$/, cache = new Map();
function load(file, cb) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return cb(err || new Error('no'));
    const c = cache.get(file); if (c && c.m === st.mtimeMs) return cb(null, c);
    fs.readFile(file, (e, data) => {
      if (e) return cb(e); const o = { m: st.mtimeMs, data, gz: null, tag: '"' + crypto.createHash('sha1').update(data).digest('base64url').slice(0, 20) + '"' };
      const done = () => { cache.set(file, o); cb(null, o); };
      if (!ZIP.test(file)) return done(); zlib.gzip(data, { level: 6 }, (x, z) => { if (!x) { o.gz = z; if (z.length < data.length && data.length > 1e6) o.data = null; } done(); });
    });
  });
}
/* ---- HELLFRONT 1918 es privado: hace falta la clave para abrir el juego y para entrar en sus salas ----
   Este repositorio es público, así que aquí solo está la huella (scrypt) de la clave, no la clave.
   Para cambiarla: en Render → Environment, crea la variable HF_CLAVE con la clave nueva. */
const CLAVE = { sal: '394016daa0084f76fe13bc87', huella: 'a60fc110712b6ebba2ddb5a517a5a9e77be7e618e08663a1f968c9b8cf915dab' };
const normK = k => String(k || '').trim().toLowerCase().replace(/[\s_]+/g, '-').slice(0, 80);
const sha = s => crypto.createHash('sha256').update(s).digest('hex'), fails = new Map(); let okSha = process.env.HF_CLAVE ? sha(normK(process.env.HF_CLAVE)) : '';
setInterval(() => fails.clear(), 600000).unref();
const ipOf = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '?';
/* true = correcta · false = incorrecta · null = demasiados intentos, hay que esperar */
function checkKey(raw, ip) {
  const k = normK(raw); if (!k) return false; const h = sha(k); if (okSha && h === okSha) return true;
  if ((fails.get(ip) || 0) >= 12 || (fails.get('*') || 0) >= 300) return null;
  if (!process.env.HF_CLAVE) { const x = crypto.scryptSync(k, CLAVE.sal, 32, { N: 1 << 14, r: 8, p: 1 }), y = Buffer.from(CLAVE.huella, 'hex'); if (x.length === y.length && crypto.timingSafeEqual(x, y)) { okSha = h; return true; } }
  fails.set(ip, (fails.get(ip) || 0) + 1); fails.set('*', (fails.get('*') || 0) + 1); return false;
}
const cookieKey = req => { const m = /(?:^|; ?)hf_k=([^;]+)/.exec(req.headers.cookie || ''); try { return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } };
const puerta = (msg, sala) => `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>HELLFRONT 1918 Online</title><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-192.png"><meta name="theme-color" content="#0a0b0e"><style>
html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#0a0b0e radial-gradient(90% 70% at 50% 100%,#3a1c10,#0a0b0e);color:#e8e0cc;font:17px/1.45 system-ui,sans-serif}form{width:min(340px,86vw);text-align:center}h1{font-size:26px;letter-spacing:.06em;margin:0 0 6px}h1 i{font-style:normal;color:#e2a45c;font-size:.62em}p{opacity:.75;margin:0 0 18px}label{display:block;text-align:left;font-size:14px;margin-bottom:6px}input{box-sizing:border-box;width:100%;font-size:18px;padding:12px 14px;background:#15171c;color:#fff;border:1px solid #5a5140;border-radius:3px}button{margin-top:12px;width:100%;font-size:18px;font-weight:700;padding:13px;background:#e2a45c;color:#14100a;border:0;border-radius:3px;cursor:pointer}b{display:block;min-height:26px;margin-top:12px;color:#ff8a70;font-weight:500}</style></head><body><form method="get" action="./"><h1>HELLFRONT 1918 <i>Online</i></h1><p>Juego privado</p><label for="k">Clave</label><input id="k" name="k" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" autofocus required>${sala ? '<input type="hidden" name="sala" value="' + sala + '">' : ''}<button>Entrar</button><b role="alert">${msg}</b></form></body></html>`;
function sendPuerta(res, msg, sala) { const b = Buffer.from(puerta(msg, sala)); res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'Content-Length': b.length }); res.end(b); }
const server = http.createServer((req, res) => {
  let url; try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) { res.writeHead(400); res.end(); return; }
  if (url === '/salud') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('ok · salas: ' + rooms.size); return; }
  if (url === '/1918') { res.writeHead(302, { Location: '/1918/' + ((req.url || '').split('?')[1] ? '?' + req.url.split('?')[1] : '') }); res.end(); return; }
  if (url === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('User-agent: *\nDisallow: /\n'); return; }
  if (url.endsWith('/')) url += 'index.html';
  /* normalizar antes de mirar la clave, para que no se pueda rodear con rutas raras */
  url = path.posix.normalize(url.replace(/\\/g, '/')); let extra = null;
  if (/^\/1918\//i.test(url)) {
    const q = new URLSearchParams((req.url || '').split('?')[1] || ''), qk = q.get('k'), sala = (/^[A-Za-z0-9]{4}$/.exec(q.get('sala') || '') || [''])[0], ip = ipOf(req);
    extra = { 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
    if (url === '/1918/manifest.webmanifest') {
      /* el icono de la pantalla de inicio del iPhone no comparte datos con Safari: su dirección de arranque lleva la clave de quien ya entró */
      load(path.join(ROOT, url), (e, o) => { if (e) { res.writeHead(404); res.end(); return; } const m = JSON.parse(o.data || zlib.gunzipSync(o.gz)), k = cookieKey(req); if (k && checkKey(k, ip)) m.start_url = './?k=' + encodeURIComponent(normK(k)); res.writeHead(200, Object.assign({ 'Content-Type': TYPES['.webmanifest'], 'Cache-Control': 'private, no-store' }, extra)); res.end(JSON.stringify(m)); });
      return;
    }
    if (!/^\/1918\/(sw\.js|icon-\d+\.png)$/.test(url)) {
      const k = qk || cookieKey(req), ok = checkKey(k, ip);
      if (!ok) { sendPuerta(res, ok === null ? 'Demasiados intentos. Espera unos minutos.' : qk ? 'Esa clave no es correcta.' : '', sala); return; }
      extra['X-HF'] = '1'; if (qk) extra['Set-Cookie'] = 'hf_k=' + encodeURIComponent(normK(k)) + '; Path=/1918/; Max-Age=34560000; SameSite=Lax' + (req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '');
    }
  }
  const file = path.normalize(path.join(ROOT, url));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end(); return; }
  load(file, (err, o) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('No encontrado'); return; }
    const h = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', ETag: o.tag, Vary: 'Accept-Encoding', 'Cache-Control': url.endsWith('three.min.js') || url.endsWith('.png') ? 'public, max-age=86400' : extra ? 'private, no-cache' : 'no-cache' }; if (extra) Object.assign(h, extra);
    if ((req.headers['if-none-match'] || '').includes(o.tag.slice(1, -1))) { res.writeHead(304, h); res.end(); return; }
    let body = o.data; if (o.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { body = o.gz; h['Content-Encoding'] = 'gzip'; } else if (!body) body = zlib.gunzipSync(o.gz);
    h['Content-Length'] = body.length; res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : body);
  });
});

/* ---- salas ---- */
const rooms = new Map(); // código -> { host: ws, peers: Map(id -> ws), next: 1 }
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() { let c; do { c = ''; for (let i = 0; i < 4; i++) c += ALPH[Math.floor(Math.random() * ALPH.length)]; } while (rooms.has(c)); return c; }
function send(ws, obj) { if (ws && ws.readyState === 1) ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); }
const cleanName = n => String(n || 'Soldado').replace(/[<>&"]/g, '').trim().slice(0, 16) || 'Soldado';

const wss = new WebSocketServer({ server, maxPayload: 1 << 20 });
wss.on('error', () => {});
wss.on('connection', (ws, req) => {
  ws.alive = true; ws.on('error', () => {}); ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    let m; const txt = raw.toString();
    /* mensajes de juego: se reenvían tal cual sin analizarlos de más */
    if (ws.room) {
      const room = rooms.get(ws.room); if (!room) return;
      if (ws.isHost) {
        /* el anfitrión puede dirigir un mensaje a un jugador: prefijo "@id|" */
        if (txt.charCodeAt(0) === 64) { const k = txt.indexOf('|'); const to = room.peers.get(+txt.slice(1, k)); send(to, txt.slice(k + 1)); }
        else room.peers.forEach(p => send(p, txt));
      } else {
        /* jugador -> anfitrión, con su número delante: "id|mensaje" */
        send(room.host, ws.pid + '|' + txt);
      }
      return;
    }
    try { m = JSON.parse(txt); } catch (e) { return; }
    if ((m.t === 'create' || m.t === 'join') && m.g === '1918') { const ok = checkKey(m.k, ipOf(req)); if (!ok) { send(ws, { t: 'error', clave: 1, msg: ok === null ? 'Demasiados intentos. Espera unos minutos.' : m.k ? 'La clave del juego no es correcta' : 'Este juego es privado: escribe la clave' }); return; } }
    if (m.t === 'create') {
      const code = newCode(); rooms.set(code, { host: ws, peers: new Map(), next: 1, game: String(m.g || '').slice(0, 12) });
      ws.room = code; ws.isHost = true; ws.pid = 0; ws.name = cleanName(m.name);
      send(ws, { t: 'created', code, id: 0 });
      console.log('Sala creada', code, 'por', ws.name);
    } else if (m.t === 'join') {
      const code = String(m.code || '').toUpperCase().trim(), room = rooms.get(code);
      if (!room) { send(ws, { t: 'error', msg: 'No existe una sala con el código ' + code }); return; }
      if (room.game !== String(m.g || '').slice(0, 12)) { send(ws, { t: 'error', msg: 'Esa sala es de ' + (room.game === '1918' ? 'HELLFRONT 1918 Online' : 'el otro HELLFRONT') + ': abre ese juego para entrar' }); return; }
      if (room.peers.size + 1 >= MAX_PLAYERS) { send(ws, { t: 'error', msg: 'La sala está llena (máximo ' + MAX_PLAYERS + ' jugadores)' }); return; }
      const id = room.next++; ws.room = code; ws.isHost = false; ws.pid = id; ws.name = cleanName(m.name);
      room.peers.set(id, ws);
      send(ws, { t: 'joined', code, id, host: room.host.name });
      send(room.host, '0|' + JSON.stringify({ t: 'peer', id, name: ws.name }));
      console.log(ws.name, 'entra en la sala', code);
    }
  });
  ws.on('close', () => {
    const room = ws.room && rooms.get(ws.room); if (!room) return;
    if (ws.isHost) { room.peers.forEach(p => { send(p, { t: 'hostgone' }); p.room = null; }); rooms.delete(ws.room); console.log('Sala cerrada', ws.room); }
    else { room.peers.delete(ws.pid); send(room.host, '0|' + JSON.stringify({ t: 'leave', id: ws.pid })); }
  });
});
/* detecta conexiones caídas (móvil sin cobertura, pestaña cerrada) */
setInterval(() => { wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; try { ws.ping(); } catch (e) {} }); }, 15000);

server.listen(PORT, () => {
  console.log('HELLFRONT listo en el puerto ' + PORT);
  const nets = require('os').networkInterfaces();
  Object.values(nets).flat().filter(n => n && n.family === 'IPv4' && !n.internal).forEach(n => console.log('  En tu red local: http://' + n.address + ':' + PORT));
});
