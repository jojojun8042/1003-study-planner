import { useRef, useState } from 'react';
import { progressOf, needSlots, blockRate, rateColor } from '../lib/progress.js';
import { STATUS } from '../lib/data.js';
import { durationLabel } from '../lib/blocks.js';

// 얼마나 했는지 고르는 바. 동그라미를 움직이거나 바를 눌러 10%씩 고르고, 손을 떼면 저장된다
// 0%는 못 했음(빨강), 100%는 다 했음(초록). 아직 안 고른 블록은 회색이다
// compact: 지금 할 일 카드에 들어가는 한 줄짜리
export function RateBar({ data, block, onPick, compact }) {
  const saved = blockRate(block);
  const [moving, setMoving] = useState(null); // 끌고 있는 동안의 값
  const ptr = useRef(null);
  const track = useRef(null);

  const value = moving ?? saved;
  const none = value == null && !block.status;
  // 안 골랐으면 지난번까지 한 만큼에서 시작한다. %가 없는 예전 "조금 남음"은 가운데에 둔다
  const at = value ?? (block.status ? 50 : progressOf(data, block.taskId) || 0);

  function valueAt(x) {
    const t = track.current; // 양쪽 테두리는 동그라미 반쪽만큼의 여백이다
    const ratio = (x - t.getBoundingClientRect().left - t.clientLeft) / t.clientWidth;
    return Math.max(0, Math.min(10, Math.round(ratio * 10))) * 10;
  }
  function pick(v) {
    setMoving(null);
    if (v !== saved) onPick(block.id, v);
  }
  function onKeyDown(e) {
    const to = { ArrowRight: at + 10, ArrowUp: at + 10, ArrowLeft: at - 10, ArrowDown: at - 10, Home: 0, End: 100 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setMoving(Math.max(0, Math.min(100, to)));
  }

  let text = '동그라미를 움직여서 골라 주세요.';
  if (value === 0) text = STATUS.missed.label;
  else if (value === 100) text = STATUS.done.label;
  else if (value != null) {
    const now = { ...data, blocks: data.blocks.map((b) => (b.id === block.id ? { ...b, status: 'partial', progress: value } : b)) };
    text = `${STATUS.partial.label}, ${durationLabel(needSlots(now, block.taskId))} 더 하면 돼요`;
  } else if (!none) text = STATUS.partial.label;

  const num = value == null ? '' : `${value}%`;
  return (
    <div className={'rate' + (compact ? ' compact' : '') + (none ? ' none' : '')} style={{ '--p': at / 100, '--c': none ? '#a7adb6' : rateColor(at) }}>
      {!compact && (
        <div className="rate-head">
          <span>할 일 전체에서 얼마나 했나요?</span>
          <b>{num}</b>
        </div>
      )}
      <div
        className="rate-bar"
        role="slider"
        tabIndex={0}
        aria-label="얼마나 했는지"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={at}
        aria-valuetext={none ? '아직 안 골랐어요' : `${num} ${text}`}
        onPointerDown={(e) => {
          if (e.button) return;
          ptr.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          setMoving(valueAt(e.clientX));
        }}
        onPointerMove={(e) => ptr.current === e.pointerId && setMoving(valueAt(e.clientX))}
        onPointerUp={(e) => {
          if (ptr.current !== e.pointerId) return;
          ptr.current = null;
          pick(valueAt(e.clientX));
        }}
        onPointerCancel={() => {
          // 위아래로 화면을 넘기려던 손짓이면 고르지 않는다
          ptr.current = null;
          setMoving(null);
        }}
        onKeyDown={onKeyDown}
        onKeyUp={() => moving != null && ptr.current == null && pick(moving)}
        onBlur={() => moving != null && ptr.current == null && pick(moving)}
      >
        <div className="rate-track" ref={track}>
          <i className="rate-thumb" />
        </div>
      </div>
      {compact ? <b className="rate-num">{num || (none ? '얼마나 했나요?' : text)}</b> : <p className="rate-text">{text}</p>}
    </div>
  );
}

// 할 일 하나의 진행률 막대와 남은 시간
export function ProgressLine({ data, taskId }) {
  const pct = progressOf(data, taskId);
  if (pct == null) return null;
  return (
    <div className="pct-line">
      <span className="pct-bar" aria-hidden="true"><i style={{ width: pct + '%', background: rateColor(pct) }} /></span>
      <span>{pct}% 했어요. {durationLabel(needSlots(data, taskId))} 남았어요.</span>
    </div>
  );
}
