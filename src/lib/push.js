import { supabase, VAPID_PUBLIC_KEY } from './supabase.js';
import { dueNotifications, nowWall } from './data.js';

export function isIOS() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return (
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true
  );
}

export function notificationSupported() {
  return 'Notification' in window && 'serviceWorker' in navigator;
}

export function permission() {
  return 'Notification' in window ? Notification.permission : 'unsupported';
}

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

const SERVER_FLAG = 'sp:serverPush';

export function serverPushActive() {
  return localStorage.getItem(SERVER_FLAG) === '1';
}

// 알림 켜기 (반드시 버튼 클릭 같은 사용자 동작 안에서 호출해야 한다)
export async function enableNotifications(userId) {
  if (!notificationSupported()) {
    return { ok: false, message: '이 브라우저는 알림을 지원하지 않는다.' };
  }
  if (isIOS() && !isStandalone()) {
    return { ok: false, message: '아이폰은 홈 화면에 추가한 앱에서만 알림을 켤 수 있다.' };
  }
  const result = await Notification.requestPermission();
  if (result !== 'granted') {
    return { ok: false, message: '알림 권한이 거부되었다. 브라우저 설정에서 허용해야 한다.' };
  }
  if (supabase && userId && VAPID_PUBLIC_KEY && 'PushManager' in window) {
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        });
      }
      const json = sub.toJSON();
      const { error } = await supabase
        .from('push_subscriptions')
        .upsert({ endpoint: json.endpoint, user_id: userId, subscription: json });
      if (error) throw error;
      localStorage.setItem(SERVER_FLAG, '1');
      return { ok: true, message: '알림이 켜졌다. 사이트를 닫아도 알림이 온다.' };
    } catch {
      localStorage.removeItem(SERVER_FLAG);
      return { ok: true, message: '알림이 켜졌다. 다만 서버 알림 등록에 실패해서 사이트가 열려 있을 때만 알림이 온다.' };
    }
  }
  localStorage.removeItem(SERVER_FLAG);
  return { ok: true, message: '알림이 켜졌다. 지금은 사이트가 열려 있을 때만 알림이 온다.' };
}

export async function disableNotifications() {
  localStorage.removeItem(SERVER_FLAG);
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) {
      if (supabase) await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      await sub.unsubscribe();
    }
  } catch {
    // 무시
  }
}

export async function showNotification(title, body, tag) {
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body, tag, icon: '/icon-192.png', badge: '/icon-192.png' });
      return;
    }
  } catch {
    // 아래 방식으로 시도
  }
  try {
    new Notification(title, { body, tag });
  } catch {
    // 무시
  }
}

// 사이트가 열려 있을 때 직접 알림을 띄우는 방식 (서버 알림이 없을 때 사용)
const LAST_KEY = 'sp:lastNotifyCheck';
const SENT_KEY = 'sp:sentNotify';

export function checkLocalNotifications(data) {
  if (permission() !== 'granted' || serverPushActive()) return;
  const now = nowWall();
  let last = Number(localStorage.getItem(LAST_KEY) || 0);
  if (!last || now - last > 15 * 60000 || last > now) last = now - 60000;
  localStorage.setItem(LAST_KEY, String(now));
  let sent = {};
  try {
    sent = JSON.parse(localStorage.getItem(SENT_KEY) || '{}');
  } catch {
    sent = {};
  }
  for (const n of dueNotifications(data, last, now)) {
    if (sent[n.key]) continue;
    sent[n.key] = now;
    showNotification(n.title, n.body, n.key);
  }
  for (const k of Object.keys(sent)) if (now - sent[k] > 3 * 86400000) delete sent[k];
  localStorage.setItem(SENT_KEY, JSON.stringify(sent));
}
