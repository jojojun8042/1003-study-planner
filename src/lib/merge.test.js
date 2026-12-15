// 사용: node --test src/lib/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { merge3 } from './merge.js';
import { createSync } from './sync.js';

const T = (id, p = {}) => ({ id, title: id, done: false, ...p });
const B = (id, start, p = {}) => ({ id, date: '2026-12-16', start, end: start + 2, status: null, ...p });

test('서로 다른 기기에서 넣은 할 일이 둘 다 남는다', () => {
  const base = { tasks: [T('a')] };
  const r = merge3(base, { tasks: [T('a'), T('m')] }, { tasks: [T('a'), T('o')] });
  assert.deepEqual(r.tasks.map((x) => x.id), ['a', 'o', 'm']);
});

test('한쪽에서 지운 것은 지워지고, 안 건드린 것은 다른 쪽 내용을 따른다', () => {
  const base = { tasks: [T('a'), T('b')] };
  const r = merge3(base, { tasks: [T('b')] }, { tasks: [T('a', { done: true }), T('b', { done: true })] });
  assert.deepEqual(r.tasks, [T('b', { done: true })]);
  assert.deepEqual(merge3(base, { tasks: [T('a', { done: true }), T('b')] }, { tasks: [T('b')] }).tasks, [T('b')]);
});

test('블록의 날짜와 시간은 한 묶음으로 움직인다', () => {
  const r = merge3({ blocks: [B('x', 10)] }, { blocks: [B('x', 20)] }, { blocks: [{ ...B('x', 10), end: 14, status: 'done' }] });
  assert.deepEqual(r.blocks, [B('x', 20, { status: 'done' })]);
});

test('설정은 항목별로, 타이머는 통째로 합친다', () => {
  const base = { settings: { a: 1, notify: { x: 1, y: 1 } }, timer: null };
  const r = merge3(base, { settings: { a: 1, notify: { x: 2, y: 1 } }, timer: null }, { settings: { a: 3, notify: { x: 1, y: 5 } }, timer: { state: 'study', segs: [] } });
  assert.deepEqual(r, { settings: { a: 3, notify: { x: 2, y: 5 } }, timer: { state: 'study', segs: [] } });
});

test('순서를 바꾸면 바꾼 순서가 남는다', () => {
  const r = merge3({ s: [T('a'), T('b')] }, { s: [T('b'), T('a')] }, { s: [T('a'), T('b'), T('c')] });
  assert.deepEqual(r.s.map((x) => x.id), ['b', 'a', 'c']);
});

test('되돌리기: 그 뒤에 한 일은 남기고 그때 한 일만 되돌린다', () => {
  const before = { blocks: [B('a', 10), B('b', 20)] };
  const after = { blocks: [B('a', 12), B('b', 20)] };
  const now = { blocks: [B('a', 12, { status: 'done' }), B('b', 22)] };
  assert.deepEqual(merge3(after, before, now).blocks, [B('a', 10, { status: 'done' }), B('b', 22)]);
});

// 시험용 서버
function setup(doc) {
  const srv = { doc: structuredClone(doc), fail: false, hold: null };
  let clock = 0;
  const store = {};
  const mk = () => {
    const s = createSync({
      load: async () => {
        if (srv.hold) await srv.hold;
        if (srv.fail) throw new Error('offline');
        return structuredClone(srv.doc);
      },
      commit: async (fn) => {
        if (srv.fail) throw new Error('offline');
        srv.doc = structuredClone(fn(structuredClone(srv.doc)));
        return structuredClone(srv.doc);
      },
      draft: { get: () => store.d || null, set: (v) => (store.d = v && structuredClone(v)) },
      now: () => clock,
    });
    return s;
  };
  return { srv, mk, store, pass: (ms) => (clock += ms) };
}

test('잠들었던 기기가 깨어나 저장해도 다른 기기에서 넣은 할 일이 남는다', async () => {
  const { srv, mk } = setup({ tasks: [T('a')], timer: null });
  const s = mk();
  await s.reload();
  srv.doc.tasks.push(T('other'));
  s.update((d) => d.tasks.push(T('mine')));
  await s.flush();
  assert.deepEqual(srv.doc.tasks.map((x) => x.id), ['a', 'other', 'mine']);
  assert.deepEqual(s.get().tasks.map((x) => x.id), ['a', 'other', 'mine']);
});

test('다시 열면 서버 내용을 받을 때까지 자동으로 바꾸는 일을 미룬다', async () => {
  const { srv, mk, pass } = setup({ tasks: [] });
  const s = mk();
  await s.reload();
  assert.equal(s.isFresh(), true);
  pass(10 * 60000);
  assert.equal(s.isFresh(), false);
  srv.fail = true;
  await s.reload();
  assert.equal(s.isFresh(), false);
  srv.fail = false;
  await s.reload();
  assert.equal(s.isFresh(), true);
});

test('저장하는 동안 지운 것이 되살아나지 않는다', async () => {
  const { srv, mk } = setup({ tasks: [] });
  const s = mk();
  await s.reload();
  s.update((d) => d.tasks.push(T('m')));
  const p = s.flush();
  s.update((d) => (d.tasks = []));
  s.receive({ tasks: [T('m')] });
  await p;
  assert.deepEqual(s.get().tasks, []);
  await s.flush();
  assert.deepEqual(srv.doc.tasks, []);
});

test('인터넷이 끊긴 채 닫아도 다음에 열 때 이어서 저장한다', async () => {
  const { srv, mk } = setup({ tasks: [T('a')] });
  const s = mk();
  await s.reload();
  srv.fail = true;
  s.update((d) => d.tasks.push(T('mine')));
  assert.equal(await s.flush(), false);
  srv.fail = false;
  srv.doc.tasks.push(T('other'));
  const s2 = mk();
  await s2.reload();
  assert.deepEqual(s2.get().tasks.map((x) => x.id), ['a', 'other', 'mine']);
  await s2.flush();
  assert.deepEqual(srv.doc.tasks.map((x) => x.id), ['a', 'other', 'mine']);
  const s3 = mk();
  await s3.reload();
  assert.equal(s3.isDirty(), false);
});
