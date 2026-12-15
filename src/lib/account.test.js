// 사용: node --test src/lib/account.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { runDeletion, deletionMessage } from './account.js';

const steps = (log, failAt) =>
  Object.fromEntries(['reauth', 'deleteLand', 'deletePush', 'deletePlan', 'deleteUser'].map((k) => [k, async () => {
    if (k === failAt) throw Object.assign(new Error(k), { code: `fail/${k}` });
    log.push(k);
  }]));

test('본인 확인을 먼저 하고, 로그인 계정은 맨 마지막에 지운다', async () => {
  const log = [];
  await runDeletion(steps(log));
  assert.deepEqual(log, ['reauth', 'deleteLand', 'deletePush', 'deletePlan', 'deleteUser']);
});

test('본인 확인을 그만두면 아무것도 지우지 않는다', async () => {
  const log = [];
  await assert.rejects(runDeletion(steps(log, 'reauth')));
  assert.deepEqual(log, []);
});

test('랜드 기록을 못 지우면 플래너 데이터와 계정은 그대로 둔다', async () => {
  const log = [];
  await assert.rejects(runDeletion(steps(log, 'deleteLand')));
  assert.deepEqual(log, ['reauth']);
});

test('이유에 맞게 안내한다', () => {
  assert.match(deletionMessage('auth/popup-closed-by-user'), /취소/);
  assert.match(deletionMessage('auth/user-mismatch'), /같은 계정/);
  assert.match(deletionMessage('auth/popup-blocked'), /팝업/);
  assert.match(deletionMessage(undefined), /다시/);
});
