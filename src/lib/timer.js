// 공부 타이머
// data.timer: 지금 재고 있는 타이머 하나 (없으면 null). 시각은 모두 ms(Date.now()).
//   { blockId, taskId, subjectId, date, startedAt, state: 'study'|'break', segStart, segs: [[k, s, e]] }
//   blockId는 할 일 블록이나 고정 일정의 id. 고정 일정이면 taskId가 비고 title에 일정 이름이 들어간다.
//   segs에는 끝난 구간만 들어간다. k는 's'(공부) 또는 'b'(쉼).
// data.timeLogs: 끝낸 기록
//   { id, blockId, taskId, subjectId, date, start, end, studyMs, breakMs, breaks, segs }
import { plannerDate } from './data.js';
import { limitStatus, capTime, dayEndMs } from './limits.js';

const KEEP_DAYS = 400;

// 타이머로 잴 수 있는 것: 할 일 블록, 그리고 종류가 공부인 고정 일정
export const canTimeFixed = (fb) => !!fb && fb.type === 'study';

// id로 블록이나 고정 일정을 찾는다. 없으면 null.
export function timerTarget(data, id) {
  const block = data.blocks.find((x) => x.id === id);
  if (block) {
    const task = data.tasks.find((x) => x.id === block.taskId);
    return { block, fixed: null, title: task ? task.title : '할 일', subjectId: (task && task.subjectId) || '', start: block.start, end: block.end };
  }
  const fixed = data.fixedBlocks.find((x) => x.id === id);
  if (!fixed) return null;
  return { block: null, fixed, title: fixed.title || '고정 일정', subjectId: fixed.subjectId || '', start: fixed.start, end: fixed.end };
}

export function timerTotals(timer, now = Date.now()) {
  if (!timer) return { studyMs: 0, breakMs: 0, curMs: 0, breaks: 0 };
  let studyMs = 0;
  let breakMs = 0;
  let breaks = 0;
  for (const [k, s, e] of timer.segs) {
    if (k === 's') studyMs += e - s;
    else {
      breakMs += e - s;
      breaks++;
    }
  }
  const curMs = Math.max(0, now - timer.segStart);
  if (timer.state === 'study') studyMs += curMs;
  else {
    breakMs += curMs;
    breaks++;
  }
  return { studyMs, breakMs, curMs, breaks };
}

function closeSeg(t, now) {
  if (now > t.segStart) t.segs.push([t.state === 'study' ? 's' : 'b', t.segStart, now]);
  t.segStart = now;
}

// 한도(하루 16시간, 연속 8시간)에 걸리면 시작하지 않고 blocked에 지금 상태를 담아 돌려준다
export function startTimer(d, blockId, now = Date.now()) {
  let finished = null;
  if (d.timer && d.timer.blockId === blockId) {
    if (d.timer.state === 'break') return { finished, blocked: resumeTimer(d, now).blocked };
    return { finished, blocked: null };
  }
  const target = timerTarget(d, blockId);
  if (!target || (target.fixed && !canTimeFixed(target.fixed))) return { finished, blocked: null };
  const st = limitStatus(d, now);
  if (st.reason) return { finished, blocked: st };
  if (d.timer) finished = stopTimer(d, now);
  d.timer = {
    blockId,
    taskId: target.block ? target.block.taskId : '',
    subjectId: target.subjectId,
    ...(target.fixed ? { title: target.title } : {}),
    date: plannerDate(new Date(now)),
    startedAt: now,
    state: 'study',
    segStart: now,
    segs: [],
  };
  return { finished, blocked: null };
}

export function pauseTimer(d, now = Date.now()) {
  const t = d.timer;
  if (!t || t.state !== 'study') return;
  closeSeg(t, now);
  t.state = 'break';
}

export function resumeTimer(d, now = Date.now()) {
  const t = d.timer;
  if (!t || t.state !== 'break') return { blocked: null };
  const st = limitStatus(d, now);
  if (st.reason) return { blocked: st };
  closeSeg(t, now);
  t.state = 'study';
  return { blocked: null };
}

// 끝내고 기록을 남긴다. 공부한 시간이 없으면(바로 끈 경우) 기록하지 않는다.
export function stopTimer(d, now = Date.now()) {
  const t = d.timer;
  if (!t) return null;
  closeSeg(t, now);
  d.timer = null;
  const { studyMs, breakMs, breaks } = timerTotals({ ...t, state: 'study', segStart: now }, now);
  if (studyMs < 1000) return null;
  // 끝이 쉬기였다면 마지막 쉼은 공부가 이어지지 않았으므로 쉰 시간에서 뺀다
  const segs = t.segs.slice();
  let bMs = breakMs;
  let bCount = breaks;
  while (segs.length && segs[segs.length - 1][0] === 'b') {
    const [, s, e] = segs.pop();
    bMs -= e - s;
    bCount--;
  }
  const log = {
    id: `log-${t.startedAt}-${t.blockId}`, // 여러 기기에서 같은 타이머를 끝내도 기록은 하나
    blockId: t.blockId,
    taskId: t.taskId,
    subjectId: t.subjectId,
    ...(t.title ? { title: t.title } : {}),
    date: t.date,
    start: t.startedAt,
    end: segs.length ? segs[segs.length - 1][2] : now,
    studyMs,
    breakMs: Math.max(0, bMs),
    breaks: Math.max(0, bCount),
    segs,
  };
  if (!Array.isArray(d.timeLogs)) d.timeLogs = [];
  d.timeLogs.push(log);
  const cutoff = now - KEEP_DAYS * 86400000;
  if (d.timeLogs.length > 50 && d.timeLogs[0].end < cutoff) d.timeLogs = d.timeLogs.filter((l) => l.end >= cutoff);
  return log;
}

// 오전 5시(플래너 날짜가 바뀌는 시각)에 타이머를 나눈다: 전날 몫은 기록으로 남기고 같은 블록으로 이어서 잰다
function rollover(d, at) {
  const t = d.timer;
  const log = stopTimer(d, at);
  d.timer = {
    blockId: t.blockId,
    taskId: t.taskId,
    subjectId: t.subjectId,
    ...(t.title ? { title: t.title } : {}),
    date: plannerDate(new Date(at)),
    startedAt: at,
    state: t.state,
    segStart: at,
    segs: [],
  };
  return log;
}

// 한도 지키기. 앱을 열 때와 타이머가 도는 동안 부른다.
// - 오전 5시를 넘겼으면 그 시각에 기록을 나눈다.
// - 한도에 닿았으면 닿은 시각까지만 기록하고 타이머를 끝낸다 (앱을 늦게 열어도 그 시각까지만).
// 돌려주는 값: { logs: 새로 남긴 기록들, stopped: { reason, log } | null }
export function enforceLimits(d, now = Date.now()) {
  const out = { logs: [], stopped: null };
  for (let i = 0; i < 500 && d.timer; i++) {
    const t = d.timer;
    const end = dayEndMs(t.date, t.segStart);
    const cap = capTime(d);
    if (cap && cap.at <= Math.min(now, end)) {
      const log = stopTimer(d, Math.max(t.segStart, cap.at));
      if (log) out.logs.push(log);
      out.stopped = { reason: cap.reason, log };
      break;
    }
    if (now < end || end <= t.segStart) break;
    const log = rollover(d, end);
    if (log) out.logs.push(log);
    if (d.timer.date === t.date) break;
  }
  return out;
}

// 지금 enforceLimits를 불러야 하는지 (데이터를 바꾸지 않고 확인만)
export function needsEnforce(d, now = Date.now()) {
  const t = d && d.timer;
  if (!t) return false;
  if (now >= dayEndMs(t.date, t.segStart)) return true;
  const cap = capTime(d);
  return !!cap && cap.at <= now;
}

// 오늘(플래너 날짜 기준) 공부한 시간: 끝낸 기록 + 지금 재는 것
export function studiedOn(data, date, { subjectId = null, blockId = null } = {}, now = Date.now()) {
  let ms = 0;
  for (const l of data.timeLogs || []) {
    if (l.date !== date) continue;
    if (subjectId !== null && l.subjectId !== subjectId) continue;
    if (blockId !== null && l.blockId !== blockId) continue;
    ms += l.studyMs;
  }
  const t = data.timer;
  if (t && t.date === date && (subjectId === null || t.subjectId === subjectId) && (blockId === null || t.blockId === blockId))
    ms += timerTotals(t, now).studyMs;
  return ms;
}

// 블록 하나에 대해 잰 공부 시간 (끝낸 기록만)
export function measuredByBlock(data) {
  const m = {};
  for (const l of data.timeLogs || []) m[l.blockId] = (m[l.blockId] || 0) + l.studyMs;
  return m;
}

export function clock(ms, withHours = true) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return withHours || h ? `${p(h)}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}

export function shortClock(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
