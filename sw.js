/* M15 FX Analytics Pro · service worker
   Deixa o site ser instalado como aplicativo. Ao abrir, busca SEMPRE a versão
   mais nova do site (igual ao navegador); a cópia guardada só aparece se o
   aparelho estiver sem internet. Firebase, fontes e o resto passam direto. */
const CACHE = 'm15fx-app-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || r.mode !== 'navigate') return;
  if (new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(new Request(r.url, { cache: 'no-cache', credentials: 'same-origin' }))
      .then(res => {
        if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put('./', c)); }
        return res;
      })
      .catch(() => caches.match('./').then(m => m || Response.error()))
  );
});
