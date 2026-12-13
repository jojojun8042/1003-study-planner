import { STATUS, FIXED_TYPES, itemsOnDate, slotLabel, subjectColor } from '../lib/data.js';

// 시간표 위의 "지금 할 일" 카드
// - 지금 하고 있어야 할 일, 다음 일정
// - 지금 할 일이 없으면 방금(1시간 안에) 끝났는데 상태를 표시하지 않은 일을 묻는다
export default function NowCard({ data, today, nowSlot, onStatus, onShow }) {
  const items = itemsOnDate(data, today).sort((a, b) => a.start - b.start);
  const tasks = {};
  for (const t of data.tasks) tasks[t.id] = t;
  const fixedType = (id) => {
    const fb = data.fixedBlocks.find((f) => f.id === id);
    const t = FIXED_TYPES.find((x) => x.value === (fb && fb.type));
    return t ? t.label : '고정';
  };

  const current = items.find((it) => it.start <= nowSlot && nowSlot < it.end && it.kind === 'block') ||
    items.find((it) => it.start <= nowSlot && nowSlot < it.end);
  const next = items.find((it) => it.start >= nowSlot && it !== current);
  const justEnded = !current || current.kind !== 'block'
    ? [...items].reverse().find((it) => it.kind === 'block' && !it.status && it.end <= nowSlot && nowSlot - it.end <= 2)
    : null;

  const minutesUntil = next ? Math.max(0, Math.round((next.start - nowSlot) * 30)) : 0;
  const untilText = minutesUntil >= 60 ? `${Math.floor(minutesUntil / 60)}시간 ${minutesUntil % 60 ? (minutesUntil % 60) + '분 ' : ''}뒤` : `${minutesUntil}분 뒤`;

  const color = (it) => (it.kind === 'block' ? subjectColor(data, tasks[it.taskId] && tasks[it.taskId].subjectId) : '#9aa0a6');
  const focus = current && current.kind === 'block' ? current : justEnded;

  return (
    <div className="nowcard" data-tour="now-card">
      <div className="now-main">
        {current ? (
          <button className="now-line" onClick={() => onShow(current)}>
            <span className="now-tag live">지금</span>
            <span className="dot" style={{ background: color(current) }} />
            <b className="now-title">{current.title}</b>
            <span className="now-time">
              ~{slotLabel(current.end)}
              {current.kind === 'fixed' ? ` · ${fixedType(current.id)}` : ''}
            </span>
          </button>
        ) : justEnded ? (
          <button className="now-line" onClick={() => onShow(justEnded)}>
            <span className="now-tag">방금 끝남</span>
            <span className="dot" style={{ background: color(justEnded) }} />
            <b className="now-title">{justEnded.title}</b>
            <span className="now-time">어땠나요?</span>
          </button>
        ) : (
          <div className="now-line idle">
            <span className="now-tag">지금</span>
            <span className="muted">{next ? '비어 있는 시간이에요' : '오늘 남은 일정이 없어요'}</span>
          </div>
        )}
        {next && (
          <button className="now-next" onClick={() => onShow(next)}>
            다음: <span className="dot" style={{ background: color(next) }} /> {next.title} · {slotLabel(next.start)} ({untilText})
          </button>
        )}
      </div>
      {focus && (
        <div className="now-status">
          {Object.entries(STATUS).map(([k, v]) => (
            <button key={k} className={'now-st st-' + k + (focus.status === k ? ' on' : '')} onClick={() => onStatus(focus.id, k)}>
              {v.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
