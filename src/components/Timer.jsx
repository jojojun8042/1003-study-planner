import { RateBar } from './Percent.jsx';
import { needSlots } from '../lib/progress.js';
import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { slotLabel, subjectColor, plannerDate } from '../lib/data.js';
import { timerTotals, timerTarget, studiedOn, clock, shortClock } from '../lib/timer.js';
import { durationLabel } from '../lib/blocks.js';
import { notificationsOn, showNotification } from '../lib/push.js';
import { useBackClose } from '../lib/back.js';
import { limitStatus, blockedMessage, warnMessage, WARN_LEFT_MS } from '../lib/limits.js';

// 1초마다 다시 그리기 (타이머가 돌 때만)
export function useTick(active, ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [active, ms]);
  return now;
}

const Play = ({ size = 22, color = '#fff' }) => (
  <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden="true">
    <path d="M7 4.5v13l11-6.5z" fill={color} />
  </svg>
);
const Pause = ({ size = 22, color = '#111' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="6" y="5" width="4.2" height="14" rx="1.5" fill={color} />
    <rect x="13.8" y="5" width="4.2" height="14" rx="1.5" fill={color} />
  </svg>
);
const Stop = ({ size = 22, color = '#fff' }) => (
  <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden="true">
    <rect x="5" y="5" width="12" height="12" rx="2.5" fill={color} />
  </svg>
);
const Down = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const Expand = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3.5 10l4.5-4.5L12.5 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function timerInfo(data) {
  const t = data.timer;
  if (!t) return null;
  const target = timerTarget(data, t.blockId);
  const task = data.tasks.find((x) => x.id === t.taskId) || null;
  const subj = data.subjects.find((s) => s.id === t.subjectId) || null;
  return {
    t,
    target,
    title: t.title || (task ? task.title : '할 일'),
    subjName: subj ? subj.name : t.title ? '고정 일정' : '과목 없음',
    color: subjectColor(data, t.subjectId),
    plannedMs: target ? (target.end - target.start) * 30 * 60000 : 0,
  };
}

// 블록이나 고정 일정 창 맨 위의 타이머 칸
export function TimerCard({ data, blockId, onStart, onPause, onResume, onStop, onExpand }) {
  const t = data.timer;
  const mine = t && t.blockId === blockId;
  // 타이머가 꺼져 있어도 한도 안내(연속 공부가 풀리는 시각 등)가 바뀌도록 가끔 다시 그린다
  const now = useTick(true, t ? 1000 : 10000);
  const target = timerTarget(data, blockId);
  if (!target) return null;
  const { block, fixed, subjectId } = target;
  const subj = data.subjects.find((s) => s.id === subjectId);
  const color = subjectColor(data, subjectId);
  const today = plannerDate(new Date(now));
  // 과목이 없는 고정 일정은 그 일정만 센다
  const todaySubj = studiedOn(data, today, fixed && !subj ? { blockId } : { subjectId }, now);
  const day = block ? block.date : today;
  const thisBlock = studiedOn(data, day, { blockId }, now) + (day !== today ? studiedOn(data, today, { blockId }, now) : 0);
  const tot = mine ? timerTotals(t, now) : null;
  const other = t && !mine ? timerInfo(data) : null;
  const lim = limitStatus(data, now);
  const blocked = !mine && lim.reason ? blockedMessage(lim) : '';
  const resumeBlocked = mine && t.state === 'break' && lim.reason ? blockedMessage(lim) : '';

  return (
    <div className={'tm-card' + (mine ? ' on' : '') + (mine && t.state === 'break' ? ' rest' : '')} style={{ '--tm-c': color }} data-tour="timer-card">
      <div className="tm-info">
        <span className="tm-label">
          {mine ? (t.state === 'break' ? '쉬는 중' : '공부 중') : '타이머'}
        </span>
        <span className="tm-big">{mine ? (t.state === 'break' ? clock(tot.curMs, false) : shortClock(tot.studyMs)) : shortClock(thisBlock)}</span>
        <span className="tm-sub">
          {mine
            ? t.state === 'break'
              ? `공부 ${shortClock(tot.studyMs)}에서 멈췄어요`
              : `쉬기 ${tot.breaks}번 · 쉰 시간 ${durationLabelMs(tot.breakMs)}`
            : `오늘 ${subj ? subj.name : fixed ? '이 일정' : '이 과목'} 공부 ${shortClock(todaySubj)} · ${fixed ? '이 일정' : '이 블록 계획'} ${durationLabel(target.end - target.start)}`}
        </span>
        {blocked || resumeBlocked ? (
          <span className="tm-warn">{blocked || resumeBlocked}</span>
        ) : (
          <span className="tm-left">{leftLabel(lim)}</span>
        )}
        {other && !blocked && <span className="tm-warn">지금 "{other.title}"을(를) 재고 있어요. 여기서 시작하면 그 타이머는 끝나요.</span>}
      </div>
      {mine ? (
        <div className="tm-acts">
          {t.state === 'break' ? (
            <button type="button" className="tm-act main" onClick={onResume} disabled={!!resumeBlocked}>
              <i><Play size={18} /></i>다시 시작
            </button>
          ) : (
            <button type="button" className="tm-act" onClick={onPause}>
              <i><Pause size={18} color="#fff" /></i>쉬기
            </button>
          )}
          <button type="button" className="tm-act stop" onClick={onStop}>
            <i><Stop size={16} /></i>끝내기
          </button>
          <button type="button" className="tm-act ghost" onClick={onExpand} aria-label="크게 보기">
            <i><Expand /></i>크게
          </button>
        </div>
      ) : (
        <button type="button" className="tm-play" onClick={onStart} disabled={!!blocked}>
          <i><Play /></i>공부 시작
        </button>
      )}
    </div>
  );
}

// 한도까지 남은 시간 문구
function leftLabel(lim) {
  return `오늘 ${shortClock(lim.dayLeftMs)} 더 잴 수 있어요 · 연속 ${shortClock(lim.streakLeftMs)} 남았어요`;
}

function durationLabelMs(ms) {
  const min = Math.round(ms / 60000);
  if (min < 1) return '0분';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h}시간` : '', m ? `${m}분` : ''].filter(Boolean).join(' ');
}

// 공부와 쉼 기록 띠
function SegBar({ t, now }) {
  const segs = [...t.segs, [t.state === 'study' ? 's' : 'b', t.segStart, now]];
  const total = Math.max(1, now - t.startedAt);
  return (
    <div className="f-log" aria-hidden="true">
      {segs.map(([k, s, e], i) => (
        <span key={i} className={k === 's' ? 'st' : 'br'} style={{ flexGrow: Math.max(0.004, (e - s) / total) }} />
      ))}
    </div>
  );
}

// 공부 중 화면 (전체 화면)
export function FocusScreen({ data, onMin, onPause, onResume, onStop }) {
  const info = timerInfo(data);
  const now = useTick(true);
  const breakMin = (data.settings.timer && data.settings.timer.breakMin) || 10;
  useBackClose(true, onMin);

  // 화면이 꺼지지 않게 (지원하는 브라우저에서만)
  useEffect(() => {
    let lock = null;
    let dead = false;
    const get = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen');
        if (dead && lock) lock.release();
      } catch {
        lock = null;
      }
    };
    get();
    const onVis = () => document.visibilityState === 'visible' && get();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      dead = true;
      document.removeEventListener('visibilitychange', onVis);
      if (lock) lock.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onMin();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onMin]);

  if (!info) return null;
  const { t, target, title, subjName, color, plannedMs } = info;
  const tot = timerTotals(t, now);
  const rest = t.state === 'break';
  const today = plannerDate(new Date(now));
  const todayAll = studiedOn(data, today, {}, now);
  const lim = limitStatus(data, now);
  const breakLimit = breakMin * 60000;
  const over = rest && tot.curMs > breakLimit;
  const pct = rest ? Math.min(100, (tot.curMs / breakLimit) * 100) : plannedMs ? Math.min(100, (tot.studyMs / plannedMs) * 100) : 0;

  return (
    <div className={'focus' + (rest ? ' rest' : '')} style={{ '--tm-c': color }} role="dialog" aria-label="공부 타이머">
      <div className="f-top">
        <button className="f-min" onClick={onMin} data-act="min">
          <Down /> 작게 보기
        </button>
        <span className="f-total">
          오늘 총 공부<b>{shortClock(todayAll)}</b>
        </span>
      </div>
      <div className="f-mid">
        <div className="f-chip">
          <i />
          {subjName}
        </div>
        <div className="f-title">{title}</div>
        <div className="f-state">{rest ? '쉬는 중' : '공부 중'}</div>
        <div className="f-time">{rest ? clock(tot.curMs, false) : clock(tot.studyMs)}</div>
        <div className="f-small">
          {rest
            ? `공부 ${shortClock(tot.studyMs)}에서 멈췄어요 · ${tot.breaks}번째 쉬기`
            : target
              ? `${slotLabel(target.start)} ~ ${slotLabel(target.end)} ${target.fixed ? '일정' : '블록 · 계획'} ${durationLabel(target.end - target.start)}`
              : `${t.title ? '일정' : '블록'}이 지워졌지만 계속 재고 있어요`}
        </div>
        <div className={'f-bar' + (over ? ' over' : '')}>
          <span style={{ width: pct + '%' }} />
        </div>
        <div className="f-small">
          {rest
            ? over
              ? `쉬는 시간이 ${breakMin}분을 넘었어요. 다시 시작해 볼까요?`
              : `쉬기 ${breakMin}분 중 ${Math.floor(tot.curMs / 60000)}분 지났어요`
            : plannedMs
              ? `계획한 시간의 ${Math.round(pct)}%`
              : ''}
        </div>
        <div className={'f-small f-limit' + (lim.leftMs <= WARN_LEFT_MS ? ' near' : '')}>{leftLabel(lim)}</div>
        <SegBar t={t} now={now} />
        <div className="f-legend">
          <span className="st">공부</span>
          <span className="br">쉼</span>
        </div>
      </div>
      <div className="f-btns">
        {rest ? (
          <button className="f-btn main" onClick={onResume} data-act="resume">
            <i><Play size={26} color="#0d2a26" /></i>다시 시작
          </button>
        ) : (
          <button className="f-btn main" onClick={onPause} data-act="pause">
            <i><Pause size={24} /></i>쉬기
          </button>
        )}
        <button className="f-btn" onClick={onStop} data-act="stop">
          <i><Stop /></i>끝내기
        </button>
      </div>
    </div>
  );
}

// 작게 보기 막대
export function MiniBar({ data, onExpand, onPause, onResume, onStop }) {
  const info = timerInfo(data);
  const now = useTick(true);
  if (!info) return null;
  const { t, title } = info;
  const tot = timerTotals(t, now);
  const rest = t.state === 'break';
  return (
    <div className={'mini' + (rest ? ' rest' : '')} data-tour="timer-mini">
      <button className="mini-main" onClick={onExpand} aria-label="타이머 크게 보기">
        <span className="m-dot" />
        <span className="m-txt">
          <b>{title}</b>
          <span>{rest ? `쉬는 중 ${clock(tot.curMs, false)}` : '공부 중'} · 눌러서 크게 보기</span>
        </span>
        <span className="m-time">{shortClock(tot.studyMs)}</span>
      </button>
      {rest ? (
        <button className="m-b" onClick={onResume} aria-label="다시 시작">
          <Play size={15} />
        </button>
      ) : (
        <button className="m-b" onClick={onPause} aria-label="쉬기">
          <Pause size={15} color="#fff" />
        </button>
      )}
      <button className="m-b" onClick={onStop} aria-label="끝내기">
        <Stop size={14} />
      </button>
    </div>
  );
}

// 쉬는 시간이 정해 둔 시간을 넘으면 한 번 알려 준다 (앱이 열려 있을 때)
export function useBreakAlert(data, toast) {
  const t = data && data.timer;
  const now = useTick(!!t && t.state === 'break', 5000);
  const [alerted, setAlerted] = useState('');
  useEffect(() => {
    if (!t || t.state !== 'break') return;
    const key = `${t.blockId}:${t.segStart}`;
    if (alerted === key) return;
    const breakMin = (data.settings.timer && data.settings.timer.breakMin) || 10;
    if (now - t.segStart < breakMin * 60000) return;
    setAlerted(key);
    toast(`쉬는 시간이 ${breakMin}분 지났어요. 다시 시작해 볼까요?`, 'warn');
    if (navigator.vibrate) navigator.vibrate([120, 80, 120]);
    if (notificationsOn() && document.visibilityState !== 'visible')
      showNotification('쉬는 시간이 끝났어요', `${breakMin}분 쉬었어요. 다시 공부를 시작해 볼까요?`, 'break-' + key);
  }, [now, t, alerted]); // eslint-disable-line react-hooks/exhaustive-deps
}

// 공부 중에 한도(하루 16시간, 연속 8시간)까지 30분 남으면 한 번 알려 준다 (앱이 열려 있을 때)
export function useLimitAlert(data, toast) {
  const t = data && data.timer;
  const now = useTick(!!t && t.state === 'study', 5000);
  const [alerted, setAlerted] = useState('');
  useEffect(() => {
    if (!t || t.state !== 'study') return;
    const lim = limitStatus(data, now);
    if (lim.reason || lim.leftMs > WARN_LEFT_MS) return;
    // 같은 날, 같은 한도에 대해서는 한 번만 알린다
    const key = lim.near === 'day' ? `day:${lim.today}` : `streak:${Math.round((now + lim.streakLeftMs) / 60000)}`;
    if (alerted === key) return;
    setAlerted(key);
    const msg = warnMessage(lim.near);
    toast(msg, 'warn');
    if (notificationsOn() && document.visibilityState !== 'visible') showNotification('공부 시간 한도가 가까워요', msg, 'limit-' + key);
  }, [now, t, alerted]); // eslint-disable-line react-hooks/exhaustive-deps
}

// 끝내기를 누른 뒤: 요약과 진행 상태 고르기
export function TimerEndSheet({ data, log, onRate, onPlace, onClose }) {
  const block = data.blocks.find((b) => b.id === log.blockId);
  const task = data.tasks.find((x) => x.id === log.taskId);
  return (
    <Modal
      title="공부를 끝냈어요"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {block && !block.status ? '나중에 표시' : '닫기'}
          </button>
          {task && block && (block.status === 'partial' || block.status === 'missed') && (
            <button className="btn primary" onClick={() => onPlace(task.id)}>
              남은 {durationLabel(needSlots(data, task.id, block.end - block.start))} 시간표에 넣기
            </button>
          )}
        </>
      }
    >
      <p className="muted">
        {log.title || (task ? task.title : '할 일')}
        {block ? ` · ${slotLabel(block.start)} ~ ${slotLabel(block.end)} 블록` : ''}
      </p>
      <div className="es-sum">
        <div>
          <span>공부한 시간</span>
          <b>{shortClock(log.studyMs)}</b>
        </div>
        <div>
          <span>쉰 시간</span>
          <b>{durationLabelMs(log.breakMs)}</b>
        </div>
        <div>
          <span>쉬기 횟수</span>
          <b>{log.breaks}번</b>
        </div>
      </div>
      {block ? (
        <>
          <RateBar data={data} block={block} onPick={onRate} />
        </>
      ) : null}
    </Modal>
  );
}
