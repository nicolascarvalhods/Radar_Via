// sw.js — Service Worker do Radar da Via (abertura instantânea e resiliência offline leve)
const STATIC_CACHE = 'radar-da-via-static-v2';
const TILES_CACHE = 'radar-da-via-tiles-v1';
const MAX_TILES = 250;

const STATIC_ASSETS = [
  './',
  './index.html',
  './risco.js',
  './api.js',
  './ui.js',
  './config.js',
  './sinistros_entorno.geojson',
  './pontos_criticos.geojson',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(async cache => {
      await Promise.allSettled(
        STATIC_ASSETS.map(url =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  const validCaches = new Set([STATIC_CACHE, TILES_CACHE]);
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => !validCaches.has(k)).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

async function trimTileCache() {
  const cache = await caches.open(TILES_CACHE);
  const keys = await cache.keys();
  if (keys.length > MAX_TILES) {
    const excess = keys.length - MAX_TILES;
    for (let i = 0; i < excess; i++) {
      await cache.delete(keys[i]);
    }
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 1. APIs dinâmicas (rotas ORS, geocoding Pelias/Photon, Supabase): sempre rede
  if (
    url.hostname.includes('openrouteservice.org') ||
    url.hostname.includes('heigit.org') ||
    url.hostname.includes('photon.komoot.io') ||
    url.hostname.includes('supabase.co')
  ) {
    return;
  }

  // 2. Tiles do OpenStreetMap: Network-First com fallback para cache (mantém mapa navegável em áreas já visitadas)
  if (url.hostname.includes('tile.openstreetmap.org')) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(TILES_CACHE).then(cache => {
              cache.put(req, copy);
              trimTileCache();
            });
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // 3. Assets estáticos e GeoJSON locais / Leaflet: Stale-While-Revalidate (abertura instantânea + atualização em segundo plano)
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(cached => {
      const networkFetch = fetch(req)
        .then(res => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then(cache => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => null);

      if (cached) return cached;

      return networkFetch.then(res => {
        if (res) return res;
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('', { status: 504, statusText: 'Offline' });
      });
    })
  );
});
