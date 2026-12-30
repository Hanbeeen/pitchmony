// 한 번 열면 인터넷 없이도 열리도록 파일을 저장해 둔다. 새 버전이 있으면 그것을 먼저 쓴다
const PIANO = ['C2', 'Ds2', 'Fs2', 'A2', 'C3', 'Ds3', 'Fs3', 'A3', 'C4', 'Ds4', 'Fs4', 'A4', 'C5', 'Ds5', 'Fs5', 'A5', 'C6'].map(n => `piano/${n}.mp3`);
const CORE = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon.svg'], SOUND = ['font/Pretendard-Medium.woff2', 'font/Pretendard-Bold.woff2', ...PIANO], NAME = 'pitch-5';
const asset = u => /\/(font|piano)\/.+\.(woff2|mp3)$/.test(new URL(u).pathname), good = (u, r) => r && r.ok && !(asset(u) && /text\/html/.test(r.headers.get('content-type') || '')); // 폴더를 빠뜨리고 올리면 소리 파일 자리에 웹페이지가 오기도 한다. 그런 것은 저장하지 않는다
addEventListener('install', e => { skipWaiting(); e.waitUntil((async () => { const c = await caches.open(NAME); await c.addAll(CORE); await Promise.all(SOUND.map(async f => { try { const r = await fetch(f); if (good(r.url, r)) await c.put(f, r); } catch {} })); })()); });
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('pitch') && k !== NAME) await caches.delete(k); await clients.claim(); })()));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(registration.scope)) return;
  e.respondWith((async () => {
    const u = e.request.url, c = await caches.open(NAME), hit = await c.match(e.request, { ignoreSearch: true }), old = good(u, hit) ? hit : null;
    if (old && asset(u)) return old; // 글꼴과 피아노 소리는 바뀌지 않는다
    const fresh = fetch(e.request, { cache: 'no-cache' }).then(r => { if (good(u, r)) { c.put(e.request, r.clone()); return r; } return asset(u) ? new Response(null, { status: 404 }) : r; });
    if (!old) return fresh;
    fresh.catch(() => {});
    return Promise.race([fresh, new Promise(r => setTimeout(r, 1200, old))]).catch(() => old);
  })());
});
