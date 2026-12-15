import { useCallback, useEffect, useRef, useState } from 'react';
import { loadData, commitData, subscribeData, draftStore } from './storage.js';
import { createSync } from './sync.js';

// 데이터 불러오기 + 변경 시 자동 저장(0.7초 뒤). 기기끼리 합치는 일은 sync.js가 한다.
// App에서 key={userId}로 쓰기 때문에 userId는 바뀌지 않는다.
export function usePlanner(userId, enabled) {
  const [data, setData] = useState(null);
  const [saveState, setSaveState] = useState('saved'); // saved | saving | error
  const [loadError, setLoadError] = useState('');
  const timer = useRef(null);
  const syncRef = useRef(null);
  if (!syncRef.current) {
    syncRef.current = createSync({
      load: () => loadData(userId),
      commit: (fn) => commitData(userId, fn),
      draft: draftStore(userId),
      onData: setData,
    });
  }
  const sync = syncRef.current;

  const save = useCallback(
    async (leaving = false) => {
      clearTimeout(timer.current);
      if (!sync.isDirty()) return;
      setSaveState('saving');
      const ok = await (leaving ? sync.leave() : sync.flush());
      clearTimeout(timer.current);
      setSaveState(ok ? 'saved' : 'error');
      if (!ok) timer.current = setTimeout(() => save(), 5000);
    },
    [sync],
  );

  const reload = useCallback(async () => {
    const e = await sync.reload();
    setLoadError(e ? e.message || '데이터를 불러오지 못했어요.' : '');
    if (sync.isDirty()) save();
  }, [sync, save]);

  useEffect(() => {
    if (!enabled) return;
    reload();
    // 실시간 동기화: 다른 기기에서 저장하면 바로 화면에 반영한다
    return subscribeData(userId, sync.receive);
  }, [enabled, userId, reload, sync]);

  // 다른 기기에서 바꾼 내용을 반영하기 위해 화면에 돌아올 때 다시 불러온다
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      sync.stale();
      reload();
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') refresh();
      else save(true);
    };
    const onLeave = () => save(true);
    // 노트북 덮개를 닫았다 연 것처럼 화면 전환 없이 멈췄던 경우
    const beat = setInterval(() => {
      if (!sync.beat()) reload();
    }, 10000);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('online', refresh);
    return () => {
      clearInterval(beat);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onLeave);
      window.removeEventListener('online', refresh);
    };
  }, [enabled, reload, save, sync]);

  // fn(draft) 안에서 draft를 직접 수정하면 된다
  const update = useCallback(
    (fn) => {
      if (!sync.update(fn)) return;
      setSaveState('saving');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => save(), 700);
    },
    [sync, save],
  );

  return { data, update, saveState, loadError, reload, isFresh: sync.isFresh };
}
