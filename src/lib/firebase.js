import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { firebaseConfig, vapidKey } from '../firebase-config.js';

// 설정값이 없으면 로컬 모드(이 브라우저에만 저장)로 동작한다
// VITE_LOCAL_ONLY=1 로 빌드하면 Firebase 없이 로컬 모드로 실행된다 (테스트용)
export const isCloud = !import.meta.env.VITE_LOCAL_ONLY && !!(firebaseConfig.apiKey && firebaseConfig.projectId);

export const app = isCloud ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const VAPID_KEY = vapidKey;
