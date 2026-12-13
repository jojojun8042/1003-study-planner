import { useCallback, useEffect, useRef, useState } from 'react';
import { loadData, saveData, subscribeData } from './storage.js';

// 데이터 불러오기 + 변경 시 자동 저장(0.7초 뒤)
export function usePlanner(userId, enabled) {
  const [data, setData] = useState(null);
  const [saveState, setSaveState] = useState('saved'); // saved | saving | error
  const [loadError, setLoadError] = useState('');
  const timer = useRef(null);
  const dirty = useRef(false);
  const latest = useRef(null);

  const reload = useCallback(async () => {
    if (dirty.current) return;
    try {
      const d = await loadData(userId);
      if (!dirty.current) {
        latest.current = d;
        setData(d);
      }
      setLoadError('');
    } catch (e) {
      setLoadError(e.message || '데이터를 불러오지 못했어요.');
    }
  }, [userId]);

  useEffect(() => {
    if (!enabled) return;
    reload();
  }, [enabled, reload]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current || !latest.current) return;
    const snapshot = latest.current;
    setSaveState('saving');
    try {
      await saveData(userId, snapshot);
      if (latest.current === snapshot) {
        dirty.current = false;
        setSaveState('saved');
      }
    } catch {
      setSaveState('error');
      timer.current = setTimeout(() => retryRef.current(), 5000);
    }
  }, [userId]);
  const retryRef = useRef(flush);
  useEffect(() => {
    retryRef.current = flush;
  }, [flush]);

  // 실시간 동기화: 다른 기기에서 저장하면 바로 화면에 반영한다
  useEffect(() => {
    if (!enabled) return;
    return subscribeData(userId, (remote) => {
      if (dirty.current) return;
      const cur = latest.current;
      if (cur && JSON.stringify(cur) === JSON.stringify(remote)) return;
      latest.current = remote;
      setData(remote);
    });
  }, [enabled, userId]);

  // 다른 기기에서 바꾼 내용을 반영하기 위해 화면에 돌아올 때 다시 불러온다
  useEffect(() => {
    if (!enabled) return;
    const onVis = () => {
      if (document.visibilityState === 'visible') reload();
      else flush();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flush);
    };
  }, [enabled, reload, flush]);

  // fn(draft) 안에서 draft를 직접 수정하면 된다
  const update = useCallback(
    (fn) => {
      if (!latest.current) return;
      const draft = structuredClone(latest.current);
      fn(draft);
      latest.current = draft;
      setData(draft);
      dirty.current = true;
      setSaveState('saving');
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 700);
    },
    [flush],
  );

  return { data, update, saveState, loadError, reload };
}
