// "조금 남음"에 적은 진행률
// %는 할 일 전체에서 얼마나 했는지이고, 표시한 블록에 남긴다 (block.progress)
import { completeAndCompact } from './blocks.js';

const marked = (data, taskId) =>
  data.blocks
    .filter((b) => b.taskId === taskId && b.status === 'partial' && b.progress)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);

// 할 일을 몇 % 했는지 (적은 적이 없으면 null). 가장 나중 블록에 적은 값을 쓴다
export function progressOf(data, taskId) {
  const last = marked(data, taskId).pop();
  return last ? last.progress : null;
}

// 앞으로 시간표에 넣을 칸 수. %를 적었으면 남은 만큼만 (30분 단위로 올림)
export function needSlots(data, taskId, fallback = 1) {
  const task = data.tasks.find((t) => t.id === taskId);
  const list = marked(data, taskId);
  if (!list.length) return (task && task.duration) || fallback;
  const total = (task && task.duration) || list[0].end - list[0].start;
  return Math.max(1, Math.ceil((total * (100 - list[list.length - 1].progress)) / 100));
}

// 블록의 진행 상태를 바꾼다. draft를 직접 수정. 반환: { removed, moved }
function applyStatus(d, blockId, next) {
  const b = d.blocks.find((x) => x.id === blockId);
  if (!b) return { removed: 0, moved: 0 };
  b.status = next;
  if (next !== 'partial') delete b.progress;
  const t = d.tasks.find((x) => x.id === b.taskId);
  if (t) {
    if (next === 'done') t.done = true;
    else if (next) t.done = false;
  }
  return next === 'done' ? completeAndCompact(d, blockId) : { removed: 0, moved: 0 };
}

// 바에서 고른 %를 블록에 남긴다. 0은 못 했음, 100은 다 했음, 그 사이는 조금 남음, null은 표시 지우기
export function applyRate(d, blockId, pct) {
  const r = applyStatus(d, blockId, pct == null ? null : pct >= 100 ? 'done' : pct > 0 ? 'partial' : 'missed');
  const b = d.blocks.find((x) => x.id === blockId);
  if (b && b.status === 'partial') b.progress = pct;
  return r;
}

// 블록에 표시한 % (표시하지 않았거나, %가 생기기 전의 "조금 남음"이면 null)
export function blockRate(b) {
  if (b.status === 'done') return 100;
  if (b.status === 'missed') return 0;
  return (b.status === 'partial' && b.progress) || null;
}

// 빨강(0%) → 노랑 → 초록(100%)
export function rateColor(pct) {
  return `hsl(${Math.round(pct <= 50 ? pct * 0.9 : 45 + (pct - 50) * 2.1)} 82% 46%)`;
}
