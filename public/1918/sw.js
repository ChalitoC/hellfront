/* HELLFRONT 1918 Online · guarda el juego en el aparato: abre al instante desde el icono, también sin conexión,
   y no espera a que despierte el servidor. En segundo plano mira si hay versión nueva. */
const CAJA = 'hf1918', JUEGO = new URL('./', self.location).href;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
let enCurso = null, nueva = 0;
/* solo se guarda lo que manda nuestro servidor con la clave correcta (cabecera X-HF): nunca la pantalla de la clave ni la de espera de Render */
function actualizar(url, avisa) {
  return enCurso = enCurso || (async () => {
    const c = await caches.open(CAJA), viejo = await c.match(JUEGO), tag = viejo && viejo.headers.get('ETag');
    const r = await fetch(url, tag ? { cache: 'no-store', credentials: 'same-origin', headers: { 'If-None-Match': tag } } : { cache: 'no-cache', credentials: 'same-origin' });
    if (r.status !== 200 || r.redirected || !r.headers.get('X-HF')) return;
    if (tag && r.headers.get('ETag') === tag) return;
    await c.put(JUEGO, r);
    if (viejo && avisa) nueva = Date.now();
    if (viejo && avisa) (await self.clients.matchAll({ type: 'window' })).forEach(w => w.postMessage('nueva'));
  })().catch(() => {}).finally(() => { enCurso = null; });
}
self.addEventListener('message', e => { if (nueva && Date.now() - nueva < 120000 && e.source) { nueva = 0; e.source.postMessage('nueva'); } if (e.data && e.data.guarda) e.waitUntil(caches.open(CAJA).then(c => c.match(JUEGO)).then(v => v ? null : actualizar(e.data.guarda, false))); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.mode !== 'navigate' || u.origin !== self.location.origin || !/^\/1918\/(index\.html)?$/.test(u.pathname)) return;
  e.respondWith((async () => {
    const v = await (await caches.open(CAJA)).match(JUEGO);
    if (v) { e.waitUntil(actualizar(u.href, true)); return v; }
    return fetch(e.request);
  })());
});
