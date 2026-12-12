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
