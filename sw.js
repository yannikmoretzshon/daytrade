/* M15 FX Analytics Pro · service worker (v2)
   Abertura instantânea: o aplicativo abre na hora a partir da cópia guardada
   no aparelho e, ao mesmo tempo, confere no GitHub se há versão nova. Se houver,
   a cópia é trocada e a página é avisada (na tela de escolha do tempo gráfico
   ela já entra na versão nova; nas outras telas aparece "Atualizar").
   Firebase (SDK), fontes e ícones também ficam guardados. Os dados da nuvem
   (banco e login) passam direto, sempre ao vivo. */
const APP = 'm15fx-app-v2';
const FIXOS = 'm15fx-fixos-v2';
const CASA = new URL('./', self.location).href;

self.addEventListener('install', e => {
  self.skipWaiting();
  /* já guarda a versão atual do site na instalação */
  e.waitUntil(caches.open(APP).then(c => fetch(CASA, { cache: 'no-cache' }).then(r => { if (r.ok) return c.put(CASA, r); }).catch(() => {})));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== APP && k !== FIXOS).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* a "impressão digital" da versão: muda sempre que o index.html muda */
function marca(r) {
  if (!r) return '';
  return (r.headers.get('etag') || '') + '|' + (r.headers.get('last-modified') || '') + '|' + (r.headers.get('content-length') || '');
}

/* avisa as janelas abertas; a que está acabando de abrir (idNova) pode ainda
   não existir quando a conferência termina, então espera ela aparecer */
async function avisar(idNova) {
  const enviados = new Set();
  for (let i = 0; i < 40; i++) {
    const cs = await self.clients.matchAll({ type: 'window' });
    cs.forEach(x => { if (!enviados.has(x.id)) { x.postMessage({ tipo: 'm15fx-nova' }); enviados.add(x.id); } });
    if (!idNova || enviados.has(idNova)) return;
    await new Promise(r => setTimeout(r, 250));
  }
}

let conferindo = null;
function conferir(idNova) {
  if (conferindo) return conferindo;
  conferindo = (async () => {
    try {
      const c = await caches.open(APP);
      const velha = await c.match(CASA);
      const nova = await fetch(CASA, { cache: 'no-cache', credentials: 'same-origin' });
      if (!nova || !nova.ok) return false;
      const mudou = !!velha && marca(velha) !== marca(nova);
      await c.put(CASA, nova);
      if (mudou) await avisar(idNova);
      return mudou;
    } catch (e) { return false; } finally { setTimeout(() => { conferindo = null; }, 1500); }
  })();
  return conferindo;
}

self.addEventListener('message', e => {
  if (e.data && e.data.tipo === 'm15fx-conferir') e.waitUntil(conferir());
});

/* guardado primeiro, renovado por trás (para o que não muda a cada versão) */
function guardadoERenovado(e, cache) {
  const r = e.request;
  e.respondWith(caches.open(cache).then(c => c.match(r).then(m => {
    const rede = fetch(r).then(res => {
      if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone());
      return res;
    }).catch(() => m);
    if (m) { e.waitUntil(rede.catch(() => {})); return m; }
    return rede;
  })));
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);

  /* o próprio site: abre na hora pela cópia e confere a versão por trás */
  if (r.mode === 'navigate' && u.origin === self.location.origin) {
    e.respondWith(caches.open(APP).then(c => c.match(CASA)).then(m => {
      if (m) { e.waitUntil(conferir(e.resultingClientId)); return m; }
      return fetch(r).then(res => {
        if (res && res.ok) { const k = res.clone(); caches.open(APP).then(c => c.put(CASA, k)); }
        return res;
      });
    }).catch(() => fetch(r)));
    return;
  }

  /* ícones e manifesto do aplicativo */
  if (u.origin === self.location.origin && (/\/icons\//.test(u.pathname) || /manifest\.webmanifest$/.test(u.pathname))) {
    guardadoERenovado(e, FIXOS); return;
  }

  /* bibliotecas do Firebase (versão fixa) e fontes */
  if ((u.hostname === 'www.gstatic.com' && u.pathname.indexOf('/firebasejs/') === 0) ||
      u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    guardadoERenovado(e, FIXOS); return;
  }
  /* o resto (banco de dados, login) passa direto, sempre ao vivo */
});
