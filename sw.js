// Opens with no signal, and never mixes files from two versions.
// tools/stamp.mjs fills in the list. Every file must match its hash before a new version is used, because
// GitHub Pages can keep serving an old copy for about ten minutes after a push.
const FILES = {"css/app.css":"59edcd8d18328954","fonts/OFL.txt":"108b4e57c9c796d3","fonts/archivo.woff2":"39e5ac09cbca157a","icons/icon-180.png":"7c88c1d2e7e4bf1f","icons/icon-192.png":"5c2e69ebe991eae0","icons/icon-512.png":"a8b9ea820584a9ba","index.html":"922948bb47b2ccd5","js/ai.js":"2b056cdcc53fe637","js/calc.js":"a852bf87444cd6ed","js/chart.js":"7bdf7fc7503cc0c5","js/coach.js":"c2fa0f1f26f1ba23","js/food.js":"91f922f9d1ed99fb","js/foods.js":"000e1eb0ca51d8fe","js/ideas.js":"f20adaf3dd0e5937","js/main.js":"b6a5a82bb8c08e3e","js/meals.js":"d1f78a2f6748b403","js/menu.js":"83817b92b66cd66e","js/plans.js":"51b7f605add94d05","js/program.js":"3e38c4416d126890","js/programs.js":"7fd796cee71c76e2","js/progress.js":"c64617e359115559","js/scene.js":"b67a59ce3e7d706e","js/settings.js":"c7d8860198c35037","js/snap.js":"075f4cea301aea29","js/stage.js":"9fe279aba943f5a3","js/state.js":"021fc08c899c4da8","js/store.js":"01a2aeded54572b5","js/timer.js":"5fc4adbb3764edeb","js/today.js":"699bff7eaedde27f","js/train.js":"1a6294c3ef0aee2e","js/ui.js":"576d0f843c69fa64","manifest.webmanifest":"1f820b15721a30d2","vendor/LICENSE.txt":"6d2db031d3a586e0","vendor/barcode.js":"762f1c02d4384d48","vendor/claude.js":"a744123158c0b1a2","vendor/zxing_reader.wasm":"98354cd653ca45dd"};
const VERSION = '91c5ab24ac437f0e'; /*version*/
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
