// 공부 타이머
// data.timer: 지금 재고 있는 타이머 하나 (없으면 null). 시각은 모두 ms(Date.now()).
//   { blockId, taskId, subjectId, date, startedAt, state: 'study'|'break', segStart, segs: [[k, s, e]] }
//   segs에는 끝난 구간만 들어간다. k는 's'(공부) 또는 'b'(쉼).
// data.timeLogs: 끝낸 기록
//   { id, blockId, taskId, subjectId, date, start, end, studyMs, breakMs, breaks, segs }
import { uid, plannerDate } from './data.js';

const KEEP_DAYS = 400;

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

export function startTimer(d, blockId, now = Date.now()) {
  let finished = null;
  if (d.timer && d.timer.blockId === blockId) {
    if (d.timer.state === 'break') resumeTimer(d, now);
    return { finished };
  }
  if (d.timer) finished = stopTimer(d, now);
  const b = d.blocks.find((x) => x.id === blockId);
  if (!b) return { finished };
  const task = d.tasks.find((x) => x.id === b.taskId);
  d.timer = {
    blockId,
    taskId: b.taskId,
    subjectId: (task && task.subjectId) || '',
    date: plannerDate(new Date(now)),
    startedAt: now,
    state: 'study',
    segStart: now,
    segs: [],
  };
  return { finished };
}

export function pauseTimer(d, now = Date.now()) {
  const t = d.timer;
  if (!t || t.state !== 'study') return;
  closeSeg(t, now);
  t.state = 'break';
}

export function resumeTimer(d, now = Date.now()) {
  const t = d.timer;
  if (!t || t.state !== 'break') return;
  closeSeg(t, now);
  t.state = 'study';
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
    id: uid(),
    blockId: t.blockId,
    taskId: t.taskId,
    subjectId: t.subjectId,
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
