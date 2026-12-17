// Cloudflare에서 2분마다 도는 알림 서버. send.mjs(GitHub Actions)와 같은 일을 한다.
// 같은 sentNotifications 기록을 쓰기 때문에 둘이 함께 돌아도 같은 알림은 한 번만 간다.
// 배포: texasland 저장소의 "플래너 알림 서버 배포" 작업 (FIREBASE_SERVICE_ACCOUNT 시크릿이 필요하다)
import { dueNotifications, wallNow } from '../src/shared/schedule.js';

const MAX_LATE_MS = 30 * 60000; // 이보다 오래 늦은 알림은 보내지 않는다
const KEEP_MS = 3 * 86400000;

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = (s) => new TextEncoder().encode(s);

let cached = { token: '', until: 0, who: '' };

// 서비스 계정으로 구글 접근 토큰 받기
async function accessToken(sa, nowMs) {
  if (cached.who === sa.client_email && nowMs < cached.until) return cached.token;
  const iat = Math.floor(nowMs / 1000);
  const claim = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat,
    exp: iat + 3600,
  };
  const head = `${b64url(text(JSON.stringify({ alg: 'RS256', typ: 'JWT' })))}.${b64url(text(JSON.stringify(claim)))}`;
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, text(head));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new Error(`구글 로그인 실패 ${res.status}`);
  const json = await res.json();
  cached = { token: json.access_token, until: nowMs + (json.expires_in - 300) * 1000, who: sa.client_email };
  return cached.token;
}

export async function run(sa, nowMs) {
  const token = await accessToken(sa, nowMs);
  const root = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents`;
  const call = (url, method = 'GET', body) =>
    fetch(url, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const read = async (path) => {
    const res = await call(`${root}/${path}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`읽기 실패 ${res.status}`);
    return (await res.json()).fields || {};
  };

  const meta = await read('meta/notifier');
  const lastRun = meta && meta.lastRun ? Number(meta.lastRun.integerValue ?? meta.lastRun.doubleValue) : nowMs - 6 * 60000;
  const fromMs = Math.max(lastRun, nowMs - MAX_LATE_MS);

  const byUser = new Map();
  let page = '';
  do {
    const res = await call(`${root}/pushTokens?pageSize=300${page && `&pageToken=${encodeURIComponent(page)}`}`);
    if (!res.ok) throw new Error(`기기 목록 읽기 실패 ${res.status}`);
    const json = await res.json();
    for (const d of json.documents || []) {
      const uid = d.fields?.uid?.stringValue;
      const device = d.fields?.token?.stringValue;
      if (uid && device) byUser.set(uid, [...(byUser.get(uid) || []), device]);
    }
    page = json.nextPageToken || '';
  } while (page);

  let sent = 0;
  for (const [uid, devices] of byUser) {
    let data;
    try {
      data = JSON.parse((await read(`planners/${uid}`)).data.stringValue);
    } catch {
      continue; // 계획이 없거나 읽지 못한 사람은 다음 번에
    }
    const tz = (data.settings && data.settings.timezone) || 'Asia/Seoul';
    for (const n of dueNotifications(data, wallNow(tz, new Date(fromMs)), wallNow(tz, new Date(nowMs)))) {
      const id = `${uid}__${n.key}`.replace(/\//g, '_');
      // 이미 보낸 알림이면 만들기가 실패한다
      const made = await call(`${root}/sentNotifications?documentId=${encodeURIComponent(id)}`, 'POST', {
        fields: { uid: { stringValue: uid }, at: { timestampValue: new Date(nowMs).toISOString() } },
      });
      if (!made.ok) continue;
      for (const device of devices) {
        const res = await call(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, 'POST', {
          message: { token: device, data: { title: n.title, body: n.body, tag: n.key }, webpush: { headers: { Urgency: 'high', TTL: '3600' } } },
        });
        if (res.ok) sent++;
        // 없어진 기기는 목록에서 지운다
        else if (res.status === 404) await call(`${root}/pushTokens/${encodeURIComponent(device)}`, 'DELETE');
      }
    }
  }

  await call(`${root}/meta/notifier?updateMask.fieldPaths=lastRun`, 'PATCH', { fields: { lastRun: { integerValue: String(nowMs) } } });

  // 3일 지난 발송 기록은 한 시간에 한 번 정리한다
  if (Math.floor(nowMs / 3600000) !== Math.floor(lastRun / 3600000)) {
    const res = await call(`${root}:runQuery`, 'POST', {
      structuredQuery: {
        from: [{ collectionId: 'sentNotifications' }],
        where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'LESS_THAN', value: { timestampValue: new Date(nowMs - KEEP_MS).toISOString() } } },
        limit: 20,
      },
    });
    if (res.ok) for (const r of await res.json()) if (r.document) await call(`https://firestore.googleapis.com/v1/${r.document.name}`, 'DELETE');
  }
  return { users: byUser.size, sent };
}

export default {
  async scheduled(event, env) {
    if (!env.FIREBASE_SERVICE_ACCOUNT) return;
    const r = await run(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT), event.scheduledTime);
    console.log(`사용자 ${r.users}명 확인, 알림 ${r.sent}건 보냄`);
  },
};
