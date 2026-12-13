/* global __APP_VERSION__ */
// 새 버전이 배포되면 웹과 홈 화면 앱 모두 알아서 새 버전으로 바꾼다.
// 입력 중이거나 블록을 끌고 있을 때는 끝날 때까지 기다린다.
const BASE = import.meta.env.BASE_URL;
const FLAG = 'sp:updated';

export function consumeUpdatedFlag() {
  const v = sessionStorage.getItem(FLAG);
  sessionStorage.removeItem(FLAG);
  return !!v;
}

export function startUpdateWatcher(canReload) {
  let pending = false;

  function tryReload() {
    if (!pending || !canReload()) return;
    pending = false;
    sessionStorage.setItem(FLAG, '1');
    const go = () => window.location.reload();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration(BASE)
        .then((r) => (r ? r.update() : null))
        .catch(() => null)
        .finally(go);
    } else go();
  }

  async function check() {
    try {
      const r = await fetch(`${BASE}version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) return;
      const { version } = await r.json();
      if (version && version !== __APP_VERSION__) pending = true;
    } catch {
      return;
    }
    tryReload();
  }

  const onVis = () => {
    if (document.visibilityState === 'visible') check();
  };
  document.addEventListener('visibilitychange', onVis);
  const t1 = setInterval(check, 3 * 60 * 1000);
  const t2 = setInterval(tryReload, 4000);
  check();
  return () => {
    document.removeEventListener('visibilitychange', onVis);
    clearInterval(t1);
    clearInterval(t2);
  };
}
