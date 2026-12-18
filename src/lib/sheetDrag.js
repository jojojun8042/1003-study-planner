import { useRef, useState } from 'react';

// 아래에서 올라오는 창(바텀 시트)의 윗부분을 끌어내려 닫기
// 조금만 내리면 다시 올라간다. grab은 손잡이 영역에, style은 창에 붙인다
export function useSheetDrag(onClose) {
  const [dy, setDy] = useState(0);
  const [closing, setClosing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef(null);

  const isSheet = () => window.matchMedia('(max-width: 760px)').matches;

  function onDown(e) {
    if (!isSheet() || closing || e.target.closest('button')) return;
    drag.current = { y0: e.clientY, t0: Date.now(), id: e.pointerId, last: 0 };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onMove(e) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    d.last = Math.max(0, e.clientY - d.y0);
    setDy(d.last);
  }

  function onUp(e) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    setDragging(false);
    const speed = d.last / Math.max(1, Date.now() - d.t0);
    if (d.last > 120 || (d.last > 40 && speed > 0.6)) {
      setClosing(true);
      setDy(window.innerHeight);
      setTimeout(() => {
        onClose();
        // 닫혀도 남아 있는 창은 다음에 제자리에서 열리게
        setClosing(false);
        setDy(0);
      }, 200);
    } else {
      setDy(0);
    }
  }

  return {
    dy,
    closing,
    grab: { onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp },
    style: { transform: dy ? `translateY(${dy}px)` : undefined, transition: dragging ? 'none' : 'transform 0.2s ease' },
  };
}
