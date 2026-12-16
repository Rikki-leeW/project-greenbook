import type { Plugin } from 'vite'

export default function pilotOfflineShell(): Plugin {
  let base = '/'
  return {
    name: 'garden-sync-offline-shell',
    apply: 'build',
    configResolved(config) { base = config.base },
    generateBundle(_, bundle) {
      const entry = Object.values(bundle).find(item => item.type === 'chunk' && item.isEntry)
      if (!entry) return
      const assets = [base, ...Object.keys(bundle).filter(name => name.startsWith('assets/')).map(name => base + name)]
      this.emitFile({
        type: 'asset',
        fileName: 'garden-offline.js',
        source: `
const base = ${JSON.stringify(base)};
const prefix = 'garden-sync-shell:' + base;
const cacheKey = prefix + ${JSON.stringify(entry.fileName)};
const assets = ${JSON.stringify(assets)};
self.addEventListener('install', event => {
  const requests = assets.map(asset => new Request(asset, { cache: 'reload' }));
  event.waitUntil(caches.open(cacheKey).then(cache => cache.addAll(requests)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheKey).map(key => caches.delete(key)))
  ).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const navigation = event.request.mode === 'navigate' && url.pathname === base;
  if (!navigation && !assets.includes(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheKey);
    if (!navigation) {
      const asset = await cache.match(url.pathname);
      if (asset) return asset;
    }
    try { return await fetch(event.request, navigation ? { cache: 'no-store' } : undefined); }
    catch (error) {
      const saved = await cache.match(navigation ? base : url.pathname);
      if (saved) return saved;
      throw error;
    }
  })());
});
`,
      })
    },
  }
}
