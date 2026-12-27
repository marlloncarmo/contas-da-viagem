// A cada versão nova da página, aumente o número em NOME: é o que faz quem já está com o app aberto trocar sozinho.
// Com internet, pega a página mais nova. Sem internet, abre a última que ficou guardada. Os dados não passam por aqui.
const NOME = 'contas-viagem-3', ARQUIVOS = ['./', 'app.js', 'conta.js', 'manifest.webmanifest', 'icone-180.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(NOME).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((n) => n.startsWith('contas-viagem') && n !== NOME).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(NOME).then(async (c) => {
    const guardada = () => c.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? c.match('./') : undefined));
    try {
      const r = await Promise.race([fetch(e.request, { cache: 'no-cache' }), new Promise((_, n) => setTimeout(n, 6000, Error('lento')))]);
      if (r.ok && !r.redirected) { c.put(e.request, r.clone()); return r; } return (await guardada()) || r;
    } catch (x) { const g = await guardada(); if (g) return g; throw x; }
  }));
});
