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
const server = http.createServer((req, res) => {
  let url; try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) { res.writeHead(400); res.end(); return; }
  if (url === '/salud') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('ok · salas: ' + rooms.size); return; }
  if (url === '/1918') { res.writeHead(302, { Location: '/1918/' + ((req.url || '').split('?')[1] ? '?' + req.url.split('?')[1] : '') }); res.end(); return; }
  if (url.endsWith('/')) url += 'index.html';
  const file = path.normalize(path.join(ROOT, url));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end(); return; }
  load(file, (err, o) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('No encontrado'); return; }
    const h = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', ETag: o.tag, Vary: 'Accept-Encoding', 'Cache-Control': url.endsWith('three.min.js') || url.endsWith('.png') ? 'public, max-age=86400' : 'no-cache' };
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
wss.on('connection', ws => {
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
