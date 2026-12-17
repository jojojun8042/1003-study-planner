// 사용: node --test src/lib/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTimer, stopTimer, enforceLimits, pauseTimer, studiedOn, timerTarget } from './timer.js';
import { dayEndMs } from './limits.js';
import { plannerDate } from './data.js';

const T0 = new Date('2026-12-16T18:00:00+09:00').getTime();
const M = 60000;
const mk = () => ({
  tasks: [{ id: 't', title: '숙제', subjectId: 's1' }],
  subjects: [{ id: 's1', name: '수학', color: '#123456' }],
  blocks: [{ id: 'b', taskId: 't', date: '2026-12-16', start: 20, end: 22 }],
  fixedBlocks: [
    { id: 'sc', type: 'school', title: '학교', days: [2], start: 6, end: 20 },
    { id: 'ac', type: 'academy', title: '미적 학원', subjectId: 's1', days: [2], start: 26, end: 30 },
    { id: 'sm', type: 'study', title: '수학 자습', subjectId: 's1', days: [2], start: 34, end: 36 },
    { id: 'no', type: 'etc', title: '저녁 식사', days: [2], start: 24, end: 25 },
    { id: 'et', type: 'study', title: '독서실', subjectId: '', days: [2], start: 30, end: 34 },
  ],
  timeLogs: [],
  timer: null,
});

test('공부 종류의 고정 일정은 타이머로 잴 수 있고, 기록에 이름과 과목이 남는다', () => {
  for (const [id, title, subjectId] of [['sm', '수학 자습', 's1'], ['et', '독서실', '']]) {
    const d = mk();
    startTimer(d, id, T0);
    assert.equal(d.timer.blockId, id);
    pauseTimer(d, T0 + 10 * M);
    const log = stopTimer(d, T0 + 15 * M);
    assert.equal(log.studyMs, 10 * M);
    assert.equal(log.title, title);
    assert.equal(log.subjectId, subjectId);
    assert.equal(log.taskId, '');
    assert.equal(studiedOn(d, log.date, { blockId: id }, T0 + 20 * M), 10 * M);
  }
});

test('학교, 학원, 그 외는 타이머를 시작하지 않고, 하던 타이머도 그대로 둔다', () => {
  const d = mk();
  for (const id of ['sc', 'ac', 'no', '없는 id']) startTimer(d, id, T0);
  assert.equal(d.timer, null);
  startTimer(d, 'b', T0);
  startTimer(d, 'sc', T0 + 5 * M);
  assert.equal(d.timer.blockId, 'b');
  assert.equal(d.timeLogs.length, 0);
  assert.equal(timerTarget(d, '없는 id'), null);
});

test('할 일에서 고정 일정으로 바꾸면 하던 것은 기록된다', () => {
  const d = mk();
  startTimer(d, 'b', T0);
  const r = startTimer(d, 'et', T0 + 5 * M);
  assert.equal(r.finished.studyMs, 5 * M);
  assert.equal(r.finished.title, undefined);
  assert.equal(d.timer.title, '독서실');
});

test('오전 5시에 나뉘어도 고정 일정 이름이 이어진다', () => {
  const d = mk();
  const end = dayEndMs(plannerDate(new Date(T0)), T0);
  startTimer(d, 'et', end - 10 * M);
  enforceLimits(d, end + 5 * M);
  assert.equal(d.timeLogs[0].title, '독서실');
  assert.equal(d.timer.title, '독서실');
  assert.equal(d.timer.blockId, 'et');
});

test('재는 동안 종류가 바뀌어도 이어서 재고 끝낼 수 있다', () => {
  const d = mk();
  startTimer(d, 'et', T0);
  d.fixedBlocks.find((f) => f.id === 'et').type = 'etc';
  assert.equal(timerTarget(d, 'et').title, '독서실');
  assert.equal(stopTimer(d, T0 + 5 * M).studyMs, 5 * M);
});
