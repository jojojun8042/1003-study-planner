// 사용: node --test src/lib/landReport.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReporter } from './landReport.js';

const tick = () => new Promise((r) => setTimeout(r, 5));

test('공부 시작과 끝을 한 번씩만 알린다', async () => {
  const sent = [];
  const r = createReporter(async (on) => (sent.push(on), true), 1);
  r.set(true);
  r.set(true);
  await tick();
  r.set(false);
  await tick();
  assert.deepEqual(sent, [true, false]);
});

test('타이머를 켠 적이 없으면 아무것도 알리지 않는다', async () => {
  const sent = [];
  createReporter(async (on) => (sent.push(on), true), 1).set(false);
  await tick();
  assert.deepEqual(sent, []);
});

test('실패하면 잠시 뒤 다시 알린다', async () => {
  let n = 0;
  const r = createReporter(async () => ++n >= 3, 1);
  r.set(true);
  await new Promise((res) => setTimeout(res, 40));
  assert.equal(n, 3);
});

test('보내는 중에 바뀌면 마지막 상태까지 알린다', async () => {
  const sent = [];
  const r = createReporter(async (on) => { sent.push(on); await tick(); return true; }, 1);
  r.set(true);
  r.set(false);
  await new Promise((res) => setTimeout(res, 40));
  assert.deepEqual(sent, [true, false]);
});

test('그만두면 더 알리지 않는다', async () => {
  let n = 0;
  const r = createReporter(async () => (n++, false), 5);
  r.set(true);
  await new Promise((res) => setTimeout(res, 1));
  r.dispose();
  await new Promise((res) => setTimeout(res, 30));
  assert.equal(n, 1);
});
