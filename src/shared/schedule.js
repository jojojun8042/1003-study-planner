// 시간 계산과 알림 계산을 담당하는 공용 모듈.
// 브라우저(React 앱)와 알림 서버 스크립트(notifier, GitHub Actions) 양쪽에서 그대로 import 한다.
// 그래서 외부 라이브러리를 쓰지 않는 순수 JS로만 작성한다.
//
// 용어
// - 칸(slot): 0~47. 0 = 05:00~05:30, 47 = 04:30~05:00(다음날 새벽)
// - 플래너 날짜(dateKey): 'YYYY-MM-DD'. 하루는 05:00에 시작하므로
//   12/15 새벽 01:00은 플래너 날짜로 12/14에 속한다.
// - wall: 특정 시간대의 "벽시계 시각"을 UTC 기준 ms 숫자로 표현한 값.
//   시간대 변환 없이 날짜/시간을 비교하기 위해 사용한다.

export const SLOTS = 48;
export const DAY_START_MIN = 5 * 60;
export const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];

const DAY_MS = 86400000;
const MIN_MS = 60000;

export function pad(n) {
  return String(n).padStart(2, '0');
}

export function slotToMinutes(slot) {
  return DAY_START_MIN + slot * 30;
}

export function slotLabel(slot) {
  const m = slotToMinutes(slot) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function keyToUTC(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function dateKeyFromUTC(ms) {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function addDays(key, n) {
  return dateKeyFromUTC(keyToUTC(key) + n * DAY_MS);
}

// 0 = 월요일 ... 6 = 일요일
export function weekdayIndex(key) {
  const w = new Date(keyToUTC(key)).getUTCDay();
  return (w + 6) % 7;
}

// b - a (일 수)
export function diffDays(a, b) {
  return Math.round((keyToUTC(b) - keyToUTC(a)) / DAY_MS);
}

export function weekStartOf(key) {
  return addDays(key, -weekdayIndex(key));
}

// 주어진 시간대의 현재 벽시계 시각
export function wallNow(timeZone, date = new Date()) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
  } catch {
    return wallNow('Asia/Seoul', date);
  }
  const g = (t) => Number(parts.find((p) => p.type === t).value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'), g('second'));
}

// 플래너 날짜 + 칸 → 벽시계 시각
export function slotWall(dateKey, slot) {
  return keyToUTC(dateKey) + slotToMinutes(slot) * MIN_MS;
}

// 벽시계 시각 → 플래너 날짜 (05:00 이전은 전날)
export function plannerDateOfWall(wall) {
  return dateKeyFromUTC(wall - DAY_START_MIN * MIN_MS);
}

// 벽시계 시각 → 그 플래너 날짜에서 몇 번째 칸인지 (소수 포함)
export function slotPositionOfWall(wall) {
  const date = plannerDateOfWall(wall);
  return (wall - slotWall(date, 0)) / (30 * MIN_MS);
}

export function fixedOccursOn(fb, dateKey) {
  if (!fb.days || !fb.days.includes(weekdayIndex(dateKey))) return false;
  if (fb.startDate && dateKey < fb.startDate) return false;
  if (fb.endDate && dateKey > fb.endDate) return false;
  if ((fb.exceptions || []).includes(dateKey)) return false;
  return true;
}

// 특정 플래너 날짜에 표시될 모든 항목 (고정 블록 + 할 일 블록)
export function itemsOnDate(data, dateKey) {
  const items = [];
  for (const fb of data.fixedBlocks || []) {
    if (!fixedOccursOn(fb, dateKey)) continue;
    items.push({
      kind: 'fixed',
      id: fb.id,
      uid: `f:${fb.id}:${dateKey}`,
      date: dateKey,
      start: fb.start,
      end: fb.end,
      title: fb.title,
      notifyBefore: fb.notifyBefore ?? null,
    });
  }
  const tasks = {};
  for (const t of data.tasks || []) tasks[t.id] = t;
  for (const b of data.blocks || []) {
    if (b.date !== dateKey) continue;
    const task = tasks[b.taskId];
    if (!task) continue;
    items.push({
      kind: 'block',
      id: b.id,
      uid: `b:${b.id}`,
      date: dateKey,
      start: b.start,
      end: b.end,
      title: task.title,
      taskId: task.id,
      status: b.status || null,
      progress: b.progress || null,
      notifyBefore: b.notifyBefore ?? null,
    });
  }
  return items;
}

// ---------------- 학원 회차 ----------------
// 학원(고정 일정 종류 academy)이 몇 번째 수업인지.
// 기준점(countFrom: { date, n })이 있으면 그 날짜의 첫 수업을 n회로 보고 거기서부터 한 회씩 올라간다.
// 기준점이 없으면 학원으로 정한 날(since)의 첫 수업을 1회로 센다.
// 휴강(예외 날짜)은 회차를 올리지 않는다.
// 같은 학원으로 연결된 고정 일정(linkId가 같음)은 하나의 학원으로 보고 회차를 함께 센다.
// all(전체 고정 일정 목록)을 넘기지 않으면 그 일정 하나만 센다.
export function academyGroup(fb, all) {
  if (!fb.linkId || !all) return [fb];
  const g = all.filter((x) => x.id !== fb.id && x.type === 'academy' && x.linkId === fb.linkId);
  return [fb, ...g];
}

function groupEvents(members, from, to, useSince) {
  const out = [];
  let d = from;
  for (let i = 0; i < 1500 && d <= to; i++) {
    for (const m of members) {
      if (useSince && m.since && d < m.since) continue;
      if (fixedOccursOn(m, d)) out.push({ date: d, start: m.start, id: m.id });
    }
    d = addDays(d, 1);
  }
  return out;
}

// 수업 순서: 날짜 → 시작 시각 → id
function cmpEvent(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.start !== b.start) return a.start - b.start;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// 연결된 일정 중 가장 최근에 정한 기준점
export function groupCountFrom(members) {
  let best = null;
  for (const m of members) {
    const c = m.countFrom;
    if (!c || !c.date || !(Number(c.n) > 0)) continue;
    if (!best || (c.at || 0) > (best.at || 0)) best = c;
  }
  return best;
}

export function academySessionNumber(fb, date, all) {
  const members = academyGroup(fb, all);
  const me = { date, start: fb.start, id: fb.id };
  const cf = groupCountFrom(members);
  if (cf) {
    const base = Math.floor(Number(cf.n));
    if (date >= cf.date) {
      const n = groupEvents(members, cf.date, date, false).filter((e) => cmpEvent(e, me) <= 0).length;
      return Math.max(0, base - 1 + n);
    }
    // 기준일 전: 기준 수업보다 앞선 회차
    const later = groupEvents(members, date, addDays(cf.date, -1), false).filter((e) => cmpEvent(e, me) > 0).length;
    return Math.max(0, base - 1 - later);
  }
  if (fb.since && date < fb.since) return 0;
  const since = members.reduce((a, m) => (m.since && m.since < a ? m.since : a), fb.since || date);
  return groupEvents(members, since, date, true).filter((e) => cmpEvent(e, me) <= 0).length;
}

// from 날짜(포함) 이후 첫 수업 날짜 (없으면 null)
export function nextOccurrence(fb, from) {
  let d = from;
  for (let i = 0; i < 400; i++) {
    if (fixedOccursOn(fb, d)) return d;
    d = addDays(d, 1);
  }
  return null;
}

export function academyLabel(fb, date, all) {
  return `${fb.title} ${academySessionNumber(fb, date, all)}회`;
}

// 끝났지만 아직 처리(할 일 추가/건너뛰기)하지 않은 학원 회차들 (최근 lookbackDays일)
export function pendingAcademySessions(data, toWall, lookbackDays = 2) {
  const out = [];
  const today = plannerDateOfWall(toWall);
  const done = data.academyDone || {};
  for (let k = lookbackDays; k >= 0; k--) {
    const date = addDays(today, -k);
    for (const fb of data.fixedBlocks || []) {
      if (fb.type !== 'academy') continue;
      if (fb.since && date < fb.since) continue;
      if (!fixedOccursOn(fb, date)) continue;
      if (slotWall(date, fb.end) > toWall) continue;
      const key = `${fb.id}:${date}`;
      if (done[key]) continue;
      out.push({ fixedId: fb.id, date, key, label: academyLabel(fb, date, data.fixedBlocks) });
    }
  }
  return out;
}

function timeToMinutes(str, fallback) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(str || '');
  if (!m) return fallback;
  return Number(m[1]) * 60 + Number(m[2]);
}

// (fromWall, toWall] 사이에 보내야 하는 알림 목록
export function dueNotifications(data, fromWall, toWall) {
  const s = (data.settings && data.settings.notify) || {};
  const out = [];
  const inWindow = (t) => t > fromWall && t <= toWall;

  // 1) 블록 시작 전 알림
  if (s.blocks !== false) {
    const today = plannerDateOfWall(toWall);
    for (const dk of [addDays(today, -1), today, addDays(today, 1)]) {
      for (const it of itemsOnDate(data, dk)) {
        const before = it.notifyBefore;
        if (before == null || before < 0) continue;
        if (it.kind === 'block' && it.status === 'done') continue;
        const t = slotWall(dk, it.start) - before * MIN_MS;
        if (!inWindow(t)) continue;
        const range = `${slotLabel(it.start)}~${slotLabel(it.end)}`;
        out.push({
          key: `${it.uid}:${before}`,
          title: it.title,
          body: before > 0 ? `${before}분 뒤에 시작해요. (${range})` : `지금 시작해요. (${range})`,
        });
      }
    }
  }

  // 1-2) 학원이 끝나면 할 일 추가 알림
  if (s.academy !== false) {
    const today = plannerDateOfWall(toWall);
    const auto = data.settings && data.settings.academy && data.settings.academy.auto;
    for (const dk of [addDays(today, -1), today]) {
      for (const fb of data.fixedBlocks || []) {
        if (fb.type !== 'academy' || !fixedOccursOn(fb, dk)) continue;
        if (fb.since && dk < fb.since) continue;
        if ((data.academyDone || {})[`${fb.id}:${dk}`]) continue;
        const t = slotWall(dk, fb.end);
        if (!inWindow(t)) continue;
        out.push({
          key: `a:${fb.id}:${dk}`,
          title: `${academyLabel(fb, dk, data.fixedBlocks)} 학원이 끝났어요`,
          body: auto ? '앱을 열면 복습, 숙제 할 일이 자동으로 추가돼요.' : '눌러서 복습, 숙제, 추가 공부 할 일을 추가해 보세요.',
        });
      }
    }
  }

  // 달력 기준 오늘 (마감일과 아침 알림은 달력 날짜 기준)
  const calToday = dateKeyFromUTC(toWall);
  const pendingTasks = (data.tasks || []).filter((t) => !t.done);

  // 2) 마감 전날 알림
  if (s.deadline !== false) {
    const t = keyToUTC(calToday) + timeToMinutes(s.deadlineTime, 21 * 60) * MIN_MS;
    if (inWindow(t)) {
      const tomorrow = addDays(calToday, 1);
      const due = pendingTasks.filter((x) => x.deadline === tomorrow);
      if (due.length) {
        out.push({
          key: `d:${calToday}`,
          title: `내일 마감인 할 일 ${due.length}개`,
          body: due.map((x) => x.title).join(', '),
        });
      }
    }
  }

  // 3) 아침 요약 알림
  if (s.morning !== false) {
    const t = keyToUTC(calToday) + timeToMinutes(s.morningTime, 7 * 60) * MIN_MS;
    if (inWindow(t)) {
      const items = itemsOnDate(data, plannerDateOfWall(t));
      const blocks = items.filter((x) => x.kind === 'block').length;
      const fixed = items.filter((x) => x.kind === 'fixed').length;
      const dueToday = pendingTasks.filter((x) => x.deadline === calToday).length;
      if (blocks || fixed || dueToday) {
        const parts = [];
        if (blocks) parts.push(`할 일 ${blocks}개`);
        if (fixed) parts.push(`고정 일정 ${fixed}개`);
        let body = parts.length ? `오늘은 ${parts.join(', ')}가 있어요.` : '오늘은 넣어 둔 일정이 없어요.';
        if (dueToday) body += ` 오늘 마감인 할 일이 ${dueToday}개 있어요.`;
        out.push({ key: `m:${calToday}`, title: '오늘의 계획', body });
      }
    }
  }

  return out;
}
