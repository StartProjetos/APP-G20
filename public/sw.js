/* Service Worker — Gestão de Expedição
 *
 * Função: permitir a INSTALAÇÃO como aplicativo (PWA) e abrir o "casco" do app
 * mais rápido. Os dados NUNCA são servidos do cache: requisições ao Firestore
 * (outra origem) passam direto pela rede.
 *
 * ATENÇÃO: o modo offline com lançamentos e sincronização NÃO está implementado.
 * Sem internet o app mostra a tela de aviso e não permite registrar operações.
 *
 * Todos os caminhos são relativos ao escopo do service worker, então o app
 * funciona na raiz do domínio ou em subpastas (ex.: GitHub Pages).
 */
const CACHE = 'gestao-expedicao-v4';
const scoped = (p) => new URL(p, self.registration.scope).href;
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'offline.html'].map(scoped);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Firestore e demais origens: sempre rede

  // Navegação: rede primeiro; sem rede, mostra o casco em cache ou a página offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(scoped('index.html'), copy));
          return res;
        })
        .catch(() => caches.match(scoped('index.html')).then((r) => r || caches.match(scoped('offline.html'))))
    );
    return;
  }

  // Arquivos estáticos (JS/CSS/imagens com hash): cache primeiro, atualiza em segundo plano
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
