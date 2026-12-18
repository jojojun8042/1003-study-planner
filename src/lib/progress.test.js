// 사용: node --test src/lib/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { progressOf, needSlots, applyStatus, setBlockProgress } from './progress.js';
import { merge3 } from './merge.js';
import { suggest } from './ai.js';
import { defaultData } from './data.js';

const mk = (task = {}) => ({
  ...defaultData(),
  tasks: [{ id: 't', title: '숙제', subjectId: '', categoryId: '', deadline: '2026-12-25', duration: 4, done: false, ...task }],
  blocks: [
    { id: 'a', taskId: 't', date: '2026-12-16', start: 10, end: 14, status: null },
    { id: 'b', taskId: 't', date: '2026-12-17', start: 10, end: 12, status: null },
  ],
});
const done = (duration, pct) => {
  const d = mk({ duration });
  applyStatus(d, 'a', 'partial');
  setBlockProgress(d, 'a', pct);
  return d;
};

test('남은 시간은 30분 단위로 올림하고, 적어도 30분이다', () => {
  assert.equal(needSlots(mk(), 't'), 4);
  for (const [len, pct, want] of [[4, 50, 2], [4, 60, 2], [4, 80, 1], [10, 70, 3], [2, 90, 1], [1, 10, 1]])
    assert.equal(needSlots(done(len, pct), 't'), want, `${len}칸 ${pct}%`);
});

test('필요한 시간을 안 정한 할 일은 처음 한 블록의 길이를 전체로 본다', () => {
  assert.equal(needSlots(mk({ duration: null }), 't', 6), 6);
  const d = done(null, 50);
  assert.equal(needSlots(d, 't', 1), 2);
  applyStatus(d, 'b', 'partial');
  setBlockProgress(d, 'b', 80);
  assert.equal(needSlots(d, 't', 1), 1);
});

test('가장 나중 블록에 적은 %를 쓰고, 표시를 지우면 그 전 %로 돌아간다', () => {
  const d = done(4, 50);
  assert.equal(progressOf(d, 't'), 50);
  applyStatus(d, 'b', 'partial');
  assert.equal(progressOf(d, 't'), 50, '%를 안 적으면 그대로');
  setBlockProgress(d, 'b', 80);
  assert.equal(progressOf(d, 't'), 80);
  applyStatus(d, 'b', 'missed');
  assert.equal(progressOf(d, 't'), 50);
  applyStatus(d, 'a', null);
  assert.equal(progressOf(d, 't'), null);
});

test('다 했음은 할 일을 끝내고 뒤쪽 블록을 지운다', () => {
  const d = mk();
  assert.equal(applyStatus(d, 'a', 'done').removed, 1);
  assert.equal(d.tasks[0].done, true);
  applyStatus(d, 'a', 'partial');
  assert.equal(d.tasks[0].done, false);
});

test('되돌리면 %도 함께 되돌아간다', () => {
  const before = mk();
  const after = done(4, 50);
  assert.equal(progressOf(merge3(after, before, after), 't'), null);
});

test('자동 스케줄도 남은 시간만큼만 넣는다', () => {
  const p = suggest(done(4, 80), '2026-12-18', 10).find((x) => x.taskId === 't');
  assert.equal(p.end - p.start, 1);
});
