// Opens with no signal, and never mixes files from two versions.
// tools/stamp.mjs fills in the list. Every file must match its hash before a new version is used, because
// GitHub Pages can keep serving an old copy for about ten minutes after a push.
const FILES = {"css/app.css":"a037a248a8886cd6","fonts/OFL.txt":"108b4e57c9c796d3","fonts/archivo.woff2":"39e5ac09cbca157a","icons/icon-180.png":"7c88c1d2e7e4bf1f","icons/icon-192.png":"5c2e69ebe991eae0","icons/icon-512.png":"a8b9ea820584a9ba","index.html":"204da33785fb63c5","js/ai.js":"2b056cdcc53fe637","js/calc.js":"7ca176b8cf13b011","js/chart.js":"7bdf7fc7503cc0c5","js/coach.js":"6b3373fa364f4bdc","js/food.js":"9a4be18a6652c6c7","js/foods.js":"7fe67a509780ff66","js/main.js":"d10032711a7d0c18","js/program.js":"67c3f744ed549294","js/progress.js":"a4926f81990e7c42","js/scene.js":"7c3dbaaed11f601b","js/settings.js":"8aaf5d3be15ec1f3","js/snap.js":"206f75065af4da68","js/stage.js":"9fe279aba943f5a3","js/state.js":"c0c8c5fcd1265ffc","js/store.js":"1010f95a47348720","js/timer.js":"5fc4adbb3764edeb","js/today.js":"dcdf0b134ff0bbd3","js/train.js":"f5bb2f0fbec2fdc6","js/ui.js":"749f7576180827d1","manifest.webmanifest":"1f820b15721a30d2","vendor/LICENSE.txt":"6d2db031d3a586e0","vendor/barcode.js":"762f1c02d4384d48","vendor/claude.js":"a744123158c0b1a2","vendor/zxing_reader.wasm":"98354cd653ca45dd"};
const VERSION = '62adb02328741d5e'; /*version*/
const PREFIX = 'cutline-', BOX = PREFIX + VERSION;

const sha = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);

self.addEventListener('install', e => e.waitUntil((async () => {
  const had = await caches.has(BOX), box = await caches.open(BOX);
  try {
    await Promise.all(Object.entries(FILES).map(async ([path, hash]) => {
      const res = await fetch(new Request(path, { cache: 'reload' }));
      if (!res.ok) throw new Error(`${path}: ${res.status}`);
      if (await sha(await res.clone().arrayBuffer()) !== hash) throw new Error(`${path}: not the new version yet`);
      await box.put(path, res);
    }));
  } catch (err) { if (!had) await caches.delete(BOX); throw err; }                                          // the same name means the same files, so it may be the copy in use
})()));

// Other sites share this origin, so only this app's own caches are ever removed.
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== BOX) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'update-now') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), scope = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const key = e.request.mode === 'navigate' ? scope.href + 'index.html' : url.origin + url.pathname;
  e.respondWith(caches.open(BOX).then(b => b.match(key)).then(hit => hit || fetch(e.request)));
});
