const V = 'jabali-wholesale-v10';
const SHELL = ['loader.js', 'install.js', 'data.js', './', 'index.html', 'style.css', 'script.js', 'manifest.json', 'assets/icons/icon-192.png', 'assets/apple-touch-icon.png', 'assets/images/ui/banner.jpg', 'assets/images/ui/bg.jpg', 'assets/images/ui/bg-light.jpg', 'assets/images/ui/banner-light.jpg', 'assets/images/ui/splash-poster.jpg', 'site-data.json'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await Promise.allSettled(SHELL.map(u => c.add(u)));
    try { const r = await fetch('assets/video/splash.mp4'); if (r.ok) await c.put('assets/video/splash.mp4', r); } catch (_) {}
    try {
      const db = await (await fetch('site-data.json', { cache: 'no-cache' })).json();
      const imgs = [...db.products.map(p => p.img), ...(db.offers || []).map(o => o.img), ...((db.settings.sections || []).flatMap(s => [s.img, s.hdr])), ...Object.values(db.settings.catImages || {})].filter(Boolean);
      await Promise.allSettled([...new Set(imgs)].map(u => c.add(u)));
    } catch (_) {}
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== V) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function rangeVideo(req) {
  const c = await caches.open(V);
  let res = await c.match('assets/video/splash.mp4');
  if (!res) { res = await fetch(req.url); if (res.ok) c.put('assets/video/splash.mp4', res.clone()); }
  const buf = await res.arrayBuffer();
  const h = req.headers.get('range');
  if (!h) return new Response(buf, { status: 200, headers: { 'Content-Type': 'video/mp4', 'Content-Length': buf.byteLength } });
  const m = /bytes=(\d+)-(\d*)/.exec(h);
  const s = +m[1], en = m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(s, en + 1), { status: 206, headers: { 'Content-Type': 'video/mp4', 'Content-Range': `bytes ${s}-${en}/${buf.byteLength}`, 'Content-Length': en - s + 1 } });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin) {
    if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
      e.respondWith(caches.open(V).then(async c => {
        const hit = await c.match(req);
        const net = fetch(req).then(r => { c.put(req, r.clone()); return r; }).catch(() => hit);
        return hit || net;
      }));
    }
    return;
  }
  if (u.pathname.endsWith('/site-data.json')) {
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put('site-data.json', cp)); } return r; }).catch(() => caches.match('site-data.json')));
    return;
  }
  if (u.pathname.endsWith('.mp4')) { e.respondWith(rangeVideo(req).catch(() => fetch(req))); return; }
  if (/\.(jpg|jpeg|png|webp|svg|ico)$/i.test(u.pathname)) {
    e.respondWith(caches.open(V).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r;
    }));
    return;
  }
  // الصفحة والبيانات: الأحدث من الشبكة، وعند انقطاع الإنترنت من النسخة المحفوظة
  e.respondWith(fetch(req).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(req, cp)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(h => h || (req.mode === 'navigate' ? caches.match('index.html') : undefined))));
});
