// 폰의 뒤로 가기 버튼 처리
// - 열린 창(블록 창, 선택 휠, 공부 중 화면 등)이 있으면 앱에서 나가지 않고 그 창부터 닫는다.
// - 닫을 창이 없으면 처음 한 번은 안내 문구만 띄우고, 2초 안에 한 번 더 누르면 앱에서 나간다.
// 방법: 방문 기록에 "막이" 항목을 하나 쌓아 두고, 뒤로 가기로 그 막이가 빠지면(popstate) 처리한다.
import { useEffect, useRef } from 'react';

const stack = []; // 닫을 수 있는 창들, 나중에 열린 것이 위
let guard = false;
let armedUntil = 0;
let onExitHint = null; // 첫 번째 뒤로 가기 때 부를 함수 (안내 문구)
let blocker = null; // 튜토리얼처럼 나가면 안 될 때 부를 함수
let started = false;

function enabled() {
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

function pushGuard() {
  if (guard) return;
  try {
    history.pushState({ spGuard: Date.now() }, '');
    guard = true;
  } catch {
    // 무시
  }
}

function onPop() {
  // 막이가 빠졌다 = 뒤로 가기를 눌렀다
  guard = false;
  const top = stack[stack.length - 1];
  if (top) {
    top.current();
    pushGuard();
    return;
  }
  if (blocker) {
    blocker();
    pushGuard();
    return;
  }
  if (Date.now() < armedUntil) {
    // 두 번째: 막이를 다시 쌓지 않고 한 번 더 뒤로 가서 앱을 나간다
    armedUntil = 0;
    history.back();
    return;
  }
  armedUntil = Date.now() + 2000;
  if (onExitHint) onExitHint();
  // 2초가 지나면 다시 막아 둔다
  setTimeout(() => {
    if (Date.now() >= armedUntil) pushGuard();
  }, 2050);
}

export function startBackGuard() {
  if (started || !enabled()) return;
  started = true;
  window.addEventListener('popstate', onPop);
  // 크롬은 사용자가 화면을 누른 뒤에 쌓은 기록만 뒤로 가기에 쓰므로, 누를 때마다 막이가 있는지 확인한다
  const ensure = () => {
    if (Date.now() >= armedUntil) pushGuard();
  };
  window.addEventListener('pointerdown', ensure, true);
  window.addEventListener('keydown', ensure, true);
}

export function setExitHint(fn) {
  onExitHint = fn;
}

export function setBackBlocker(fn) {
  blocker = fn;
}

// 열려 있는 동안 뒤로 가기를 누르면 onBack을 부른다
export function useBackClose(active, onBack) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    if (!active) return;
    const entry = { current: () => ref.current && ref.current() };
    stack.push(entry);
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [active]);
}
