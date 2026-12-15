import { doc, getDoc, runTransaction, serverTimestamp, onSnapshot } from 'firebase/firestore';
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

// 서버의 지금 내용을 fn으로 바꿔 저장하고, 저장된 내용을 돌려준다.
// 읽고 쓰는 사이에 다른 기기가 저장하면 Firestore가 처음부터 다시 한다.
export async function commitData(userId, fn) {
  if (db && userId) {
    const ref = doc(db, 'planners', userId);
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const next = fn(normalizeData(snap.exists() ? JSON.parse(snap.data().data || 'null') : null));
      tx.set(ref, { data: JSON.stringify(next), updatedAt: serverTimestamp() });
      return next;
    });
  }
  const next = fn(await loadData(userId));
  localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  return next;
}

// 서버에 아직 저장하지 못한 내용을 이 기기에 남겨 둔다
export function draftStore(userId) {
  const key = `sp:draft:${userId || 'local'}`;
  return {
    get: () => {
      try {
        return JSON.parse(localStorage.getItem(key) || 'null');
      } catch {
        return null;
      }
    },
    set: (v) => {
      try {
        if (v) localStorage.setItem(key, JSON.stringify(v));
        else localStorage.removeItem(key);
      } catch {
        // 저장 공간이 없으면 건너뛴다
      }
    },
  };
}

// 다른 기기에서 바꾼 내용을 바로 받아온다 (Firebase 연결 시에만)
// 내 기기에서 저장 중인 변경(hasPendingWrites)은 무시한다
export function subscribeData(userId, onData) {
  if (!db || !userId) return () => {};
  return onSnapshot(doc(db, 'planners', userId), (snap) => {
    if (snap.metadata.hasPendingWrites || snap.metadata.fromCache || !snap.exists()) return;
    try {
      onData(normalizeData(JSON.parse(snap.data().data || 'null')));
    } catch {
      // 무시
    }
  });
}
