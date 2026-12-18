// 사용: node --test src/lib/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { progressOf, needSlots, applyRate, blockRate } from './progress.js';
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
  applyRate(d, 'a', pct);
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
  applyRate(d, 'b', 80);
  assert.equal(needSlots(d, 't', 1), 1);
});

test('가장 나중 블록에 적은 %를 쓰고, 표시를 지우면 그 전 %로 돌아간다', () => {
  const d = done(4, 50);
  assert.equal(progressOf(d, 't'), 50);
  d.blocks[1].status = 'partial';
  assert.equal(progressOf(d, 't'), 50, '% 없이 저장된 예전 표시는 그대로');
  applyRate(d, 'b', 80);
  assert.equal(progressOf(d, 't'), 80);
  applyRate(d, 'b', 0);
  assert.equal(progressOf(d, 't'), 50);
  applyRate(d, 'a', null);
  assert.equal(progressOf(d, 't'), null);
});

test('다 했음은 할 일을 끝내고 뒤쪽 블록을 지운다', () => {
  const d = mk();
  assert.equal(applyRate(d, 'a', 100).removed, 1);
  assert.equal(d.tasks[0].done, true);
  applyRate(d, 'a', 40);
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

test('바에서 고른 값이 상태가 된다: 0은 못 했음, 100은 다 했음, 그 사이는 조금 남음', () => {
  const d = mk();
  const b = d.blocks[1];
  assert.equal(blockRate(b), null);
  for (const [pct, status] of [[0, 'missed'], [10, 'partial'], [90, 'partial'], [100, 'done'], [null, null]]) {
    applyRate(d, 'b', pct);
    assert.equal(b.status, status);
    assert.equal(blockRate(b), pct);
    assert.equal(b.progress, status === 'partial' ? pct : undefined);
  }
});
