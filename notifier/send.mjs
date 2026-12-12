// GitHub Actions에서 5분마다 실행되는 알림 스크립트
// 1) 알림을 켠 기기(pushTokens)를 모은다
// 2) 그 사용자의 플래너 데이터를 읽어 보낼 시간이 된 알림을 계산한다
// 3) Firebase Cloud Messaging으로 보낸다 (같은 알림은 한 번만)
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { dueNotifications, wallNow } from '../src/shared/schedule.js';

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) {
  console.log('FIREBASE_SERVICE_ACCOUNT 비밀 값이 없어서 건너뛴다.');
  process.exit(0);
}

initializeApp({ credential: cert(JSON.parse(raw)) });
const db = getFirestore();
const messaging = getMessaging();

const MAX_LATE_MS = 30 * 60000; // 이보다 오래 늦은 알림은 보내지 않는다
const nowMs = Date.now();

const metaRef = db.doc('meta/notifier');
const meta = await metaRef.get();
const lastRun = meta.exists ? meta.data().lastRun : nowMs - 6 * 60000;
const fromMs = Math.max(lastRun, nowMs - MAX_LATE_MS);

const tokenSnap = await db.collection('pushTokens').get();
const byUser = new Map();
for (const d of tokenSnap.docs) {
  const { uid, token } = d.data();
  if (!uid || !token) continue;
  if (!byUser.has(uid)) byUser.set(uid, []);
  byUser.get(uid).push(token);
}

const DEAD = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);
let sent = 0;

for (const [uid, tokens] of byUser) {
  const snap = await db.doc(`planners/${uid}`).get();
  if (!snap.exists) continue;
  let data;
  try {
    data = JSON.parse(snap.data().data);
  } catch {
    continue;
  }
  const tz = (data.settings && data.settings.timezone) || 'Asia/Seoul';
  const list = dueNotifications(data, wallNow(tz, new Date(fromMs)), wallNow(tz, new Date(nowMs)));

  for (const n of list) {
    const id = `${uid}__${n.key}`.replace(/\//g, '_');
    try {
      // 이미 보낸 알림이면 create가 실패한다
      await db.collection('sentNotifications').doc(id).create({ uid, at: FieldValue.serverTimestamp() });
    } catch {
      continue;
    }
    const res = await messaging.sendEachForMulticast({
      tokens,
      data: { title: n.title, body: n.body, tag: n.key },
      webpush: { headers: { Urgency: 'high', TTL: '3600' } },
    });
    sent += res.successCount;
    await Promise.all(
      res.responses.map((r, i) =>
        !r.success && r.error && DEAD.has(r.error.code) ? db.doc(`pushTokens/${tokens[i]}`).delete() : null,
      ),
    );
  }
}

await metaRef.set({ lastRun: nowMs });

// 3일 지난 발송 기록 정리
const old = await db
  .collection('sentNotifications')
  .where('at', '<', Timestamp.fromMillis(nowMs - 3 * 86400000))
  .limit(300)
  .get();
await Promise.all(old.docs.map((d) => d.ref.delete()));

console.log(`사용자 ${byUser.size}명 확인, 알림 ${sent}건 보냄`);
