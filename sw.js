// 앱 파일을 폰에 저장해 두고 두 번째부터 바로 열리게 함.
// 화면(index.html)은 인터넷 먼저 → 안 되면 저장본. 나머지 파일은 저장본을 바로 쓰고 뒤에서 새로 받아 둠.
// 모임 데이터(Supabase)는 저장하지 않음 — 항상 최신으로 받음.
const CACHE = 'bg-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => { const c = res.clone(); caches.open(CACHE).then((ca) => ca.put(req, c)); return res; })
      .catch(() => caches.match(req).then((r) => r || caches.match('./'))));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (ca) => {
    const hit = await ca.match(req);
    const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') ca.put(req, res.clone()); return res; });
    if (hit) { net.catch(() => {}); return hit; }
    return net;
  }));
});
