/* Churro Sensei 1.2 · funciona sin internet: guarda la app en el teléfono.
   Solo borra cachés propias (prefijo cs-app-): no toca nada de otras páginas del mismo dominio.
   1.2: aviso diario de copia de seguridad (sincronización periódica del navegador, si la permite). */
const CACHE = 'cs-app-1.5.1-20261218a';
const FILES = ['./', './index.html', './manifest.webmanifest', './libs/xlsx.full.min.js', './libs/jspdf.umd.min.js', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-180.png', './fonts/fonts.css', './fonts/plus-jakarta-sans-latin-400-normal.woff2', './fonts/plus-jakarta-sans-latin-500-normal.woff2', './fonts/plus-jakarta-sans-latin-600-normal.woff2', './fonts/plus-jakarta-sans-latin-700-normal.woff2', './fonts/plus-jakarta-sans-latin-800-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cs-app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
    // la app: primero intenta la versión nueva (si hay internet), si no usa la guardada
    e.respondWith(fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; }).catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; }).catch(() => hit)));
  }
});
// ---- aviso diario: lee solo el estado del aviso (base «cs-avisos»), nunca los datos del negocio ----
const NI = ts => new Date(ts - 6 * 36e5).toISOString().slice(0, 10); // Nicaragua: UTC-6 fijo
function avisos() { return new Promise(res => { try { const r = indexedDB.open('cs-avisos', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => res([]); r.onsuccess = () => { try { const out = []; const cur = r.result.transaction('kv').objectStore('kv').openCursor(); cur.onsuccess = () => { const c = cur.result; if (c) { if (c.value && typeof c.value === 'object' && 'remind' in c.value) out.push(c.value); c.continue(); } else res(out); }; cur.onerror = () => res(out); } catch (e) { res([]); } }; } catch (e) { res([]); } }); }
async function revisarRespaldo() {
  const now = Date.now(); const mins = new Date(now - 6 * 36e5).getUTCHours() * 60 + new Date(now - 6 * 36e5).getUTCMinutes();
  for (const a of await avisos()) {
    if (!a.remind) continue;
    if (a.lastBackup && NI(a.lastBackup) === NI(now)) continue; // ya respaldó hoy
    if (mins < (a.hour || 22) * 60 + (a.min || 0) && !(a.lastBackup && NI(a.lastBackup) < NI(now - 864e5))) continue; // antes de la hora, salvo que ayer tampoco respaldó
    await self.registration.showNotification(a.name || 'Churro Sensei', { body: 'Falta la copia de seguridad de hoy. Toca para abrir la app y respaldar.', tag: 'respaldo', renotify: false, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: (a.url || self.registration.scope) + '?respaldo=1' } });
  }
}
self.addEventListener('periodicsync', e => { if (e.tag === 'respaldo-diario') e.waitUntil(revisarRespaldo()); });
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { const c = cs.find(x => x.url.startsWith(self.registration.scope)); if (c) { c.navigate(url).catch(() => {}); return c.focus(); } return self.clients.openWindow(url); }));
});
