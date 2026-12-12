import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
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
