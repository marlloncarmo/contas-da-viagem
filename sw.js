// O app mudou para /cabao: este aqui só limpa a cópia antiga e sai de cena.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((n) => n.startsWith('contas-viagem')).map((n) => caches.delete(n)))).then(() => self.registration.unregister()).then(() => self.clients.matchAll({ type: 'window' })).then((cs) => Promise.all(cs.map((c) => c.navigate(c.url).catch(() => {}))))));
