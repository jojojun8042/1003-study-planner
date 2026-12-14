// 서비스 워커: 오프라인 캐시와 푸시 알림을 담당한다
const CACHE = 'study-planner-v2';
const SCOPE = self.registration.scope; // 예: https://아이디.github.io/1003-study-planner/
const ICON = new URL('icon-192.png', SCOPE).href;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// 네트워크를 먼저 쓰고, 연결이 없을 때만 저장해 둔 파일을 쓴다
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches
          .match(req)
          .then((r) => r || (req.mode === 'navigate' ? caches.match(SCOPE) : undefined))
          .then((r) => r || Response.error()),
      ),
  );
});

self.addEventListener('push', (event) => {
  // Firebase Cloud Messaging 데이터 메시지는 { data: { title, body, tag } } 형태로 온다
  let raw = {};
  try {
    raw = event.data ? event.data.json() : {};
  } catch {
    raw = { body: event.data ? event.data.text() : '' };
  }
  const d = raw.data || raw.notification || raw;
  event.waitUntil(
    self.registration.showNotification(d.title || '텍사스 플래너', {
      body: d.body || '',
      tag: d.tag,
      icon: ICON,
      badge: ICON,
      data: { url: d.url || SCOPE },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || SCOPE;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) return c.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
