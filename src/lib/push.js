import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { getMessaging, getToken, deleteToken, isSupported } from 'firebase/messaging';
import { app, db, VAPID_KEY } from './firebase.js';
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

const BASE = import.meta.env.BASE_URL;
export const ICON = `${BASE}icon-192.png`;

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE });
  } catch {
    return null;
  }
}

const TOKEN_KEY = 'sp:fcmToken';

const SERVER_FLAG = 'sp:serverPush';
const OFF_FLAG = 'sp:pushOff'; // 이 기기에서 알림을 껐는지
const OWNER_KEY = 'sp:pushUid'; // 이 기기의 알림을 등록한 계정

export function serverPushActive() {
  return localStorage.getItem(SERVER_FLAG) === '1';
}

// 이 기기에서 알림을 쓰는지 (브라우저가 허용했고, 설정에서 끄지 않았을 때)
export function notificationsOn() {
  return permission() === 'granted' && localStorage.getItem(OFF_FLAG) !== '1';
}

// 서버 알림에 등록해야 하는지: 알림을 쓰는데 아직 등록하지 않았거나, 다른 계정으로 등록돼 있을 때
export function needsRegister(userId) {
  return notificationsOn() && !!userId && (!serverPushActive() || localStorage.getItem(OWNER_KEY) !== userId);
}

// 알림 켜기 (반드시 버튼 클릭 같은 사용자 동작 안에서 호출해야 한다)
export async function enableNotifications(userId) {
  if (!notificationSupported()) {
    return { ok: false, message: '이 브라우저는 알림을 지원하지 않아요.' };
  }
  if (isIOS() && !isStandalone()) {
    return { ok: false, message: '아이폰은 홈 화면에 추가한 앱에서만 알림을 켤 수 있어요.' };
  }
  const result = await Notification.requestPermission();
  if (result !== 'granted') {
    return { ok: false, message: '알림 권한이 거부되었어요. 브라우저 설정에서 허용해 주세요.' };
  }
  localStorage.removeItem(OFF_FLAG);
  if (app && db && userId && VAPID_KEY && (await isSupported().catch(() => false))) {
    try {
      const reg = (await registerServiceWorker()) || (await navigator.serviceWorker.ready);
      const token = await getToken(getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
      if (!token) throw new Error('no token');
      await setDoc(doc(db, 'pushTokens', token), {
        uid: userId,
        token,
        userAgent: navigator.userAgent.slice(0, 200),
        createdAt: serverTimestamp(),
      });
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(SERVER_FLAG, '1');
      localStorage.setItem(OWNER_KEY, userId);
      return { ok: true, message: '알림이 켜졌어요. 사이트를 닫아도 알림이 와요. (몇 분 늦게 올 수 있어요)' };
    } catch {
      localStorage.removeItem(SERVER_FLAG);
      return { ok: true, message: '알림이 켜졌어요. 다만 서버 알림 등록에 실패해서 사이트가 열려 있을 때만 알림이 와요.' };
    }
  }
  localStorage.removeItem(SERVER_FLAG);
  return { ok: true, message: '알림이 켜졌어요. 지금은 사이트가 열려 있을 때만 알림이 와요.' };
}

// 이 기기의 서버 알림 등록을 지운다 (로그아웃할 때도 쓴다)
export async function unregisterPush() {
  localStorage.removeItem(SERVER_FLAG);
  const token = localStorage.getItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(OWNER_KEY);
  try {
    if (db && token) await deleteDoc(doc(db, 'pushTokens', token));
    if (app) await deleteToken(getMessaging(app));
  } catch {
    // 무시
  }
}

export async function disableNotifications() {
  localStorage.setItem(OFF_FLAG, '1');
  await unregisterPush();
}

export async function showNotification(title, body, tag) {
  try {
    const reg = await navigator.serviceWorker.getRegistration(BASE);
    if (reg) {
      await reg.showNotification(title, { body, tag, icon: ICON, badge: ICON });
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
  if (!notificationsOn() || serverPushActive()) return;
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
