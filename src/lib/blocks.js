import { SLOTS, itemsOnDate, nowSlotPosition, todayKey, formatDate } from './data.js';

// 마감일 뒤에 블록을 넣으려고 하면 오류 문구를 돌려준다
export function deadlineError(task, date) {
  if (task && task.deadline && date > task.deadline) {
    return `마감일(${formatDate(task.deadline)}) 뒤에는 넣을 수 없어요.`;
  }
  return '';
}

// 할 일의 마감일을 바꿀 때, 이미 마감일 뒤에 놓인 블록 수
export function blocksAfterDeadline(data, taskId, deadline, exceptBlockId) {
  if (!deadline) return 0;
  return data.blocks.filter((b) => b.taskId === taskId && b.id !== exceptBlockId && b.date > deadline).length;
}

// 같은 할 일의 앞쪽 블록을 끝냈을 때:
// 1) 그보다 뒤에 있는 같은 할 일 블록(아직 상태 표시 안 한 것)을 지운다
// 2) 지운 블록이 있던 날, 그 뒤에 있던 할 일 블록들을 앞으로 당겨 빈 시간을 채운다
//    - 그날 안에서만 움직인다
//    - 고정 일정을 넘어가지 않는다
//    - 이미 지난 시간, 상태를 표시한 블록은 움직이지 않는다
// draft(데이터 사본)를 직접 수정하고 { removed, moved } 를 돌려준다
export function completeAndCompact(d, blockId) {
  const block = d.blocks.find((b) => b.id === blockId);
  if (!block) return { removed: 0, moved: 0 };

  const isLater = (b) =>
    b.taskId === block.taskId &&
    b.id !== block.id &&
    !b.status &&
    (b.date > block.date || (b.date === block.date && b.start > block.start));

  const later = d.blocks.filter(isLater);
  if (!later.length) return { removed: 0, moved: 0 };
  d.blocks = d.blocks.filter((b) => !isLater(b));

  const byDate = {};
  for (const b of later) (byDate[b.date] ||= []).push(b);

  const today = todayKey();
  const nowPos = nowSlotPosition();
  let moved = 0;

  for (const date of Object.keys(byDate)) {
    if (date < today) continue;
    const anchor = Math.min(...byDate[date].map((b) => b.start));
    const minSlot = date === today ? Math.ceil(nowPos) : 0;

    const items = itemsOnDate(d, date);
    const fixed = items.filter((it) => it.kind === 'fixed');
    const movable = d.blocks
      .filter((b) => b.date === date && !b.status && b.start >= anchor && b.start >= minSlot)
      .sort((a, b) => a.start - b.start);
    const movableIds = new Set(movable.map((b) => b.id));

    const occ = new Array(SLOTS).fill(false);
    for (const it of items) {
      if (it.kind === 'block' && movableIds.has(it.id)) continue;
      for (let s = it.start; s < it.end; s++) occ[s] = true;
    }

    for (const b of movable) {
      const len = b.end - b.start;
      let barrier = 0;
      for (const f of fixed) if (f.end <= b.start) barrier = Math.max(barrier, f.end);
      const lo = Math.max(anchor, barrier, minSlot);
      let target = b.start;
      for (let s = lo; s < b.start; s++) {
        let ok = true;
        for (let i = s; i < s + len; i++) {
          if (occ[i]) {
            ok = false;
            break;
          }
        }
        if (ok) {
          target = s;
          break;
        }
      }
      if (target !== b.start) {
        b.start = target;
        b.end = target + len;
        moved++;
      }
      for (let i = b.start; i < b.end; i++) occ[i] = true;
    }
  }
  return { removed: later.length, moved };
}

// ---------------------------------------------------------------
// 배치 도우미
// ---------------------------------------------------------------

// 그날 고정 일정이 차지한 칸 (true = 고정 일정)
export function fixedOccupancy(data, date) {
  const occ = new Array(SLOTS).fill(false);
  for (const it of itemsOnDate(data, date)) {
    if (it.kind !== 'fixed') continue;
    for (let s = it.start; s < it.end; s++) occ[s] = true;
  }
  return occ;
}

// 시작 칸이 고정 일정 안이면 가장 가까운 빈 칸으로 옮긴다 (len 칸이 들어갈 수 있으면 우선)
export function nearestFreeStart(data, date, start, len) {
  const occ = fixedOccupancy(data, date);
  const fits = (s) => {
    if (s < 0 || s + len > SLOTS) return false;
    for (let i = s; i < s + len; i++) if (occ[i]) return false;
    return true;
  };
  if (!occ[start]) return start;
  for (let k = 1; k < SLOTS; k++) {
    if (fits(start - k)) return start - k;
    if (fits(start + k)) return start + k;
  }
  // 통째로 들어갈 곳이 없으면 비어 있는 가장 가까운 칸
  for (let k = 1; k < SLOTS; k++) {
    if (start + k < SLOTS && !occ[start + k]) return start + k;
    if (start - k >= 0 && !occ[start - k]) return start - k;
  }
  return start;
}

// 필요한 시간(len 칸)을 start부터 채우되, 고정 일정이 있으면 건너뛰고 나눈다
// 반환: { segments: [{start, end}], leftover: 하루 안에 못 넣은 칸 수 }
export function splitAroundFixed(data, date, start, len) {
  const occ = fixedOccupancy(data, date);
  const segments = [];
  let s = start;
  let remaining = len;
  while (remaining > 0 && s < SLOTS) {
    if (occ[s]) {
      s++;
      continue;
    }
    let e = s;
    while (e < SLOTS && !occ[e] && e - s < remaining) e++;
    segments.push({ start: s, end: e });
    remaining -= e - s;
    s = e;
  }
  return { segments, leftover: remaining };
}

// 새로 놓은 블록과 겹치는 그날 뒤쪽 할 일 블록들을 차례로 뒤로 민다
// - 고정 일정은 건너뛰어 그 뒤로 보낸다
// - 상태를 표시한 블록은 움직이지 않는다
// - 하루 끝(05:00)을 넘으면 더 밀지 못하고 남는다
// draft를 직접 수정. 반환: { moved, overflow }
export function pushLaterBlocks(d, date, placedIds) {
  const placed = d.blocks.filter((b) => placedIds.includes(b.id));
  if (!placed.length) return { moved: 0, overflow: 0 };
  const from = Math.min(...placed.map((b) => b.start));

  const occ = fixedOccupancy(d, date);
  for (const b of d.blocks) {
    if (b.date !== date) continue;
    if (placedIds.includes(b.id) || b.status || b.end <= from) {
      if (placedIds.includes(b.id) || b.status) for (let s = b.start; s < b.end; s++) occ[s] = true;
    }
  }
  const movable = d.blocks
    .filter((b) => b.date === date && !placedIds.includes(b.id) && !b.status && b.end > from)
    .sort((a, b) => a.start - b.start);

  let moved = 0;
  let overflow = 0;
  for (const b of movable) {
    const len = b.end - b.start;
    let s = b.start;
    const clash = (x) => {
      for (let i = x; i < x + len; i++) if (occ[i]) return true;
      return false;
    };
    while (s + len <= SLOTS && clash(s)) s++;
    if (s + len > SLOTS) {
      overflow++;
      continue;
    }
    if (s !== b.start) {
      b.start = s;
      b.end = s + len;
      moved++;
    }
    for (let i = b.start; i < b.end; i++) occ[i] = true;
  }
  return { moved, overflow };
}

// 날짜 범위 안에서 len 칸이 비어 있는 가장 빠른 시간 (고정 일정, 다른 블록 모두 피함)
export function findEarliestFree(data, fromDate, toDate, len, nowSlot, today, excludeBlockId) {
  let date = fromDate;
  for (let n = 0; n < 31 && date <= toDate; n++) {
    const occ = new Array(SLOTS).fill(false);
    for (const it of itemsOnDate(data, date)) {
      if (it.kind === 'block' && it.id === excludeBlockId) continue;
      for (let s = it.start; s < it.end; s++) occ[s] = true;
    }
    let s0 = date === today ? Math.ceil(nowSlot) : 2; // 오늘이면 지금 이후, 다른 날은 07:00부터
    for (let s = Math.max(0, s0); s + len <= SLOTS; s++) {
      let ok = true;
      for (let i = s; i < s + len; i++) {
        if (occ[i]) {
          ok = false;
          break;
        }
      }
      if (ok) return { date, start: s, end: s + len };
    }
    date = nextDate(date);
  }
  return null;
}

function nextDate(key) {
  const [y, m, dd] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, dd + 1));
  return t.toISOString().slice(0, 10);
}

// 아직 안 끝난 할 일 중 같은 이름이 있는지
export function duplicateTask(data, title, exceptId) {
  const t = title.trim();
  return data.tasks.find((x) => !x.done && x.id !== exceptId && x.title.trim() === t) || null;
}

export function durationLabel(slots) {
  const h = Math.floor(slots / 2);
  const m = slots % 2 ? '30분' : '';
  return h ? `${h}시간${m ? ' ' + m : ''}` : m;
}
