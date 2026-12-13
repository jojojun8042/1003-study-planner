import { doc, getDoc, setDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { db } from './firebase.js';
import { normalizeData } from './data.js';

const LOCAL_KEY = 'sp:data';

// Firestore에는 planners/{사용자 id} 문서 하나에 전체 데이터를 JSON 문자열로 저장한다
export async function loadData(userId) {
  if (db && userId) {
    const snap = await getDoc(doc(db, 'planners', userId));
    if (!snap.exists()) return normalizeData(null);
    let parsed = null;
    try {
      parsed = JSON.parse(snap.data().data || 'null');
    } catch {
      parsed = null;
    }
    return normalizeData(parsed);
  }
  try {
    return normalizeData(JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'));
  } catch {
    return normalizeData(null);
  }
}

export async function saveData(userId, data) {
  if (db && userId) {
    await setDoc(doc(db, 'planners', userId), {
      data: JSON.stringify(data),
      updatedAt: serverTimestamp(),
    });
    return;
  }
  localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
}

// 다른 기기에서 바꾼 내용을 바로 받아온다 (Firebase 연결 시에만)
// 내 기기에서 저장 중인 변경(hasPendingWrites)은 무시한다
export function subscribeData(userId, onData) {
  if (!db || !userId) return () => {};
  return onSnapshot(doc(db, 'planners', userId), (snap) => {
    if (snap.metadata.hasPendingWrites || !snap.exists()) return;
    try {
      onData(normalizeData(JSON.parse(snap.data().data || 'null')));
    } catch {
      // 무시
    }
  });
}
