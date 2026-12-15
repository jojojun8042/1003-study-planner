// 공부 시간 제한
// - 하루(플래너 날짜, 오전 5시 시작)에 16시간까지만 잰다.
// - 쉬는 시간 10분 미만으로 이어진 공부는 "연속"으로 보고, 연속 8시간까지만 잰다.
//   (짧게 쉰 시간은 연속을 끊지 않지만 공부 시간에 더하지도 않는다)
// - 정확히 16시간, 8시간이 되는 순간까지는 기록하고 그 순간 타이머를 끝낸다.
// 이 파일은 계산만 한다. 데이터를 바꾸는 일은 timer.js의 enforceLimits가 한다.
import { localTimeZone, wallNow, slotWall, addDays, plannerDateOfWall } from './data.js';

export const DAY_LIMIT_MS = 16 * 3600000;
export const STREAK_LIMIT_MS = 8 * 3600000;
export const STREAK_RESET_MS = 10 * 60000;
export const WARN_LEFT_MS = 30 * 60000;

// 이만큼 오래된 기록은 연속 계산에서 보지 않는다 (계산을 가볍게)
const LOOKBACK_MS = 3 * 86400000;

// ms 시각의 시간대 차이 (벽시계 - 실제). wallNow가 초 아래를 버리므로 분 단위로 맞춘다.
function offsetAt(ms) {
  return Math.round((wallNow(localTimeZone(), new Date(ms)) - ms) / 60000) * 60000;
}

// 플래너 날짜가 시작하는 시각(ms, 그날 오전 5시)
export function dayStartMs(dateKey, refMs = Date.now()) {
  return slotWall(dateKey, 0) - offsetAt(refMs);
}

// 플래너 날짜가 끝나는 시각(ms, 다음날 오전 5시)
export function dayEndMs(dateKey, refMs = Date.now()) {
  return slotWall(addDays(dateKey, 1), 0) - offsetAt(refMs);
}

// ms 시각 → 플래너 날짜
export function dateOfMs(ms) {
  return plannerDateOfWall(wallNow(localTimeZone(), new Date(ms)));
}

// 공부 구간 목록 [[시작, 끝], ...] (끝 시각 순)
// 끝낸 기록의 공부 구간 + 지금 타이머에서 끝난 공부 구간.
// openUntil을 주면 지금 재는 공부 구간도 [segStart, openUntil]로 넣는다.
export function studyIntervals(data, now = Date.now(), openUntil = null) {
  const from = now - LOOKBACK_MS;
  const out = [];
  for (const l of data.timeLogs || []) {
    if (!l || !(l.end >= from)) continue;
    for (const seg of l.segs || []) {
      if (!Array.isArray(seg) || seg[0] !== 's') continue;
      if (seg[2] > seg[1] && seg[2] >= from) out.push([seg[1], seg[2]]);
    }
  }
  const t = data.timer;
  if (t) {
    for (const seg of t.segs || []) {
      if (Array.isArray(seg) && seg[0] === 's' && seg[2] > seg[1]) out.push([seg[1], seg[2]]);
    }
    if (openUntil !== null && t.state === 'study' && openUntil > t.segStart) out.push([t.segStart, openUntil]);
  }
  out.sort((a, b) => a[1] - b[1]);
  return out;
}

// [from, to) 안에 들어간 공부 시간
export function studyBetween(intervals, from, to) {
  let ms = 0;
  for (const [s, e] of intervals) {
    const a = Math.max(s, from);
    const b = Math.min(e, to);
    if (b > a) ms += b - a;
  }
  return ms;
}

// at 시각에 이어지고 있는 연속 공부 시간과, 그 연속이 끊기는 시각
export function streakAt(intervals, at) {
  let sum = 0;
  let cur = at;
  let lastEnd = null;
  for (let i = intervals.length - 1; i >= 0; i--) {
    let [s, e] = intervals[i];
    if (s >= cur) continue;
    if (e > cur) e = cur;
    if (cur - e >= STREAK_RESET_MS) break;
    if (lastEnd === null) lastEnd = e;
    sum += e - s;
    cur = s;
    if (sum >= STREAK_LIMIT_MS) break;
  }
  return { ms: sum, resetAt: lastEnd === null ? at : lastEnd + STREAK_RESET_MS };
}

// 지금 상태: 오늘 남은 시간, 연속 남은 시간, 막힌 이유
export function limitStatus(data, now = Date.now()) {
  const intervals = studyIntervals(data, now, now);
  const today = dateOfMs(now);
  const dayUsed = studyBetween(intervals, dayStartMs(today, now), dayEndMs(today, now));
  const streak = streakAt(intervals, now);
  const dayLeftMs = Math.max(0, DAY_LIMIT_MS - dayUsed);
  const streakLeftMs = Math.max(0, STREAK_LIMIT_MS - streak.ms);
  let reason = null;
  if (dayLeftMs < 1000) reason = 'day';
  else if (streakLeftMs < 1000) reason = 'streak';
  return {
    today,
    dayUsedMs: dayUsed,
    dayLeftMs,
    streakMs: streak.ms,
    streakLeftMs,
    leftMs: Math.min(dayLeftMs, streakLeftMs),
    near: dayLeftMs <= streakLeftMs ? 'day' : 'streak',
    reason,
    streakResetAt: streak.resetAt,
  };
}

// 지금 재는 공부 구간이 한도에 닿는 시각과 이유 (공부 중이 아니면 null)
export function capTime(data) {
  const t = data.timer;
  if (!t || t.state !== 'study') return null;
  const T = t.segStart;
  const intervals = studyIntervals(data, T).filter(([, e]) => e <= T);
  const dayUsed = studyBetween(intervals, dayStartMs(t.date, T), dayEndMs(t.date, T));
  const streak = streakAt(intervals, T).ms;
  const dayLeft = DAY_LIMIT_MS - dayUsed;
  const streakLeft = STREAK_LIMIT_MS - streak;
  return dayLeft <= streakLeft ? { at: T + dayLeft, reason: 'day' } : { at: T + streakLeft, reason: 'streak' };
}

function hhmm(ms) {
  const w = new Date(wallNow(localTimeZone(), new Date(ms)));
  return `${String(w.getUTCHours()).padStart(2, '0')}:${String(w.getUTCMinutes()).padStart(2, '0')}`;
}

// 시작을 막을 때 보여 줄 문구
export function blockedMessage(status) {
  if (!status || !status.reason) return '';
  if (status.reason === 'day') return '오늘은 16시간을 다 공부했어요. 오전 5시부터 다시 잴 수 있어요.';
  return `8시간 연속으로 공부했어요. 10분 이상 쉰 뒤 ${hhmm(status.streakResetAt)}부터 다시 시작할 수 있어요.`;
}

// 한도에 닿아 타이머를 끝냈을 때 보여 줄 문구
export function stoppedMessage(reason) {
  if (reason === 'day') return '오늘 공부 시간이 16시간에 닿아서 타이머를 끝내고 기록했어요. 오전 5시부터 다시 잴 수 있어요.';
  return '8시간 연속으로 공부해서 타이머를 끝내고 기록했어요. 10분 이상 쉰 뒤에 다시 시작할 수 있어요.';
}

// 30분 남았을 때 한 번 보여 줄 문구
export function warnMessage(near) {
  if (near === 'day') return '오늘 공부할 수 있는 시간이 30분 남았어요.';
  return '연속 공부 시간이 30분 남았어요. 8시간이 되면 타이머가 끝나요.';
}
