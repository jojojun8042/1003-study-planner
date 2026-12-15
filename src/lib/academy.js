import { addDays, josa } from './data.js';
import { academyLabel } from '../shared/schedule.js';

export const ACADEMY_ITEMS = [
  { key: 'review', label: '배운 내용 복습', suffix: '복습', cat: { id: 'cat-review', name: '복습' } },
  { key: 'homework', label: '숙제', suffix: '숙제', cat: { id: 'cat-homework', name: '숙제' } },
  { key: 'extra', label: '추가 공부', suffix: '추가 공부', cat: { id: 'cat-extra', name: '추가 공부' } },
];

function ensureCategory(d, cat) {
  const byId = d.categories.find((c) => c.id === cat.id);
  if (byId) return byId.id;
  const byName = d.categories.find((c) => c.name === cat.name);
  if (byName) return byName.id;
  d.categories.push({ ...cat });
  return cat.id;
}

// 학원 회차 하나에 대해 고른 할 일을 만든다 (블록은 만들지 않는다)
// picks: { review: true, homework: false, extra: true }
// draft를 직접 수정하고 만든 할 일 제목 목록을 돌려준다
export function addAcademyTasks(d, fixedId, date, picks) {
  const fb = d.fixedBlocks.find((f) => f.id === fixedId);
  const made = [];
  if (fb) {
    const base = academyLabel(fb, date, d.fixedBlocks);
    for (const it of ACADEMY_ITEMS) {
      if (!picks[it.key]) continue;
      const title = `${base}-${it.suffix}`;
      const id = `ac-${fixedId}-${date}-${it.key}`; // 여러 기기에서 동시에 추가해도 할 일은 하나
      if (d.tasks.some((t) => t.id === id)) continue;
      if (d.tasks.some((t) => !t.done && t.title.trim() === title)) continue;
      d.tasks.push({
        id,
        title,
        subjectId: fb.subjectId || '',
        categoryId: ensureCategory(d, it.cat),
        duration: null,
        deadline: addDays(date, 7),
        memo: '',
        aiData: !!d.settings.aiDefault,
        done: false,
        createdAt: new Date().toISOString(),
        fromAcademy: fixedId,
      });
      made.push(title);
    }
  }
  markAcademyDone(d, `${fixedId}:${date}`, date);
  return made;
}

export function markAcademyDone(d, key, date) {
  d.academyDone = d.academyDone || {};
  d.academyDone[key] = date;
  // 오래된 기록 정리 (60일)
  const cutoff = addDays(date, -60);
  for (const k of Object.keys(d.academyDone)) if (d.academyDone[k] < cutoff) delete d.academyDone[k];
}

export function academyToastText(label, made) {
  if (!made.length) return `${label} 학원 할 일은 이미 있어요.`;
  return `${josa(label, '를', '을')} 마친 할 일 ${made.length}개를 추가했어요.`;
}
