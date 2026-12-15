// 사용: node --test src/lib/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { addAcademyTasks } from './academy.js';
import { stopTimer } from './timer.js';

test('두 기기에서 같은 타이머를 끝내도 기록 번호가 같다', () => {
  const mk = () => ({ timeLogs: [], timer: { blockId: 'b', taskId: 't', subjectId: '', date: '2026-12-16', startedAt: 1000, state: 'study', segStart: 1000, segs: [] } });
  assert.equal(stopTimer(mk(), 61000).id, stopTimer(mk(), 63000).id);
});

test('두 기기에서 학원 할 일을 자동으로 추가해도 번호가 같고, 한 번 더 부르면 늘지 않는다', () => {
  const mk = () => ({ categories: [], tasks: [], academyDone: {}, settings: {}, fixedBlocks: [{ id: 'f', type: 'academy', title: '수학', days: [2], start: 1, end: 3 }] });
  const [a, b] = [mk(), mk()];
  for (const d of [a, b]) addAcademyTasks(d, 'f', '2026-12-16', { review: true, homework: true });
  assert.deepEqual(a.tasks.map((t) => t.id), b.tasks.map((t) => t.id));
  for (const t of a.tasks) t.done = true;
  addAcademyTasks(a, 'f', '2026-12-16', { review: true, homework: true });
  assert.equal(a.tasks.length, 2);
});
