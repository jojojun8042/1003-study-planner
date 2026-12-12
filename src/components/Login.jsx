import { useEffect, useState } from 'react';
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult } from 'firebase/auth';
import { auth } from '../lib/firebase.js';

const FALLBACK_CODES = ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'];

function messageFor(code) {
  if (code === 'auth/unauthorized-domain') return '이 주소가 Firebase 승인된 도메인에 없어요. Firebase 콘솔에서 도메인을 추가해 주세요.';
  if (code === 'auth/popup-closed-by-user') return '로그인 창이 닫혔어요. 다시 눌러 주세요.';
  if (code === 'auth/network-request-failed') return '인터넷 연결을 확인해 주세요.';
  return '로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
}

export default function Login() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // 다른 방식(페이지 이동)으로 로그인했다가 돌아온 경우의 오류 표시
  useEffect(() => {
    getRedirectResult(auth).catch((e) => setError(messageFor(e.code)));
  }, []);

  async function google() {
    setBusy(true);
    setError('');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      if (FALLBACK_CODES.includes(e.code)) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (e2) {
          setError(messageFor(e2.code));
        }
      } else {
        setError(messageFor(e.code));
      }
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div className="login-card">
        <div className="logo-mark" aria-hidden="true">
          <svg width="40" height="40" viewBox="0 0 40 40"><rect x="2" y="2" width="36" height="36" rx="9" fill="var(--accent)" /><path d="M11 13h18M11 20h18M11 27h11" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>
        </div>
        <h1>1003 공부 플래너</h1>
        <p className="muted">하루를 30분 단위로 나눠 공부 계획을 세워요. 휴대폰과 컴퓨터에서 같은 계획을 볼 수 있어요.</p>
        <button className="btn google" onClick={google} disabled={busy}>
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          {busy ? '로그인 중' : '구글 계정으로 로그인'}
        </button>
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
