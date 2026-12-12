import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { firebaseConfig, vapidKey } from '../firebase-config.js';

// 설정값이 없으면 로컬 모드(이 브라우저에만 저장)로 동작한다
export const isCloud = !!(firebaseConfig.apiKey && firebaseConfig.projectId);

export const app = isCloud ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const VAPID_KEY = vapidKey;
