// 사용: node --test notifier/worker.test.mjs  (가짜 구글 서버로 시험한다)
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { run } from './worker.js';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const sa = { project_id: 'p', client_email: 'a@p', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
const at = (t) => new Date(`2026-12-17T${t}:00+09:00`).getTime();

function fakeGoogle(db, deadDevices = []) {
  const out = { pushed: [], deleted: [] };
  const reply = (status, body = {}) => new Response(JSON.stringify(body), { status });
  globalThis.fetch = async (url, o = {}) => {
    url = decodeURIComponent(String(url));
    const body = o.body && typeof o.body === 'string' ? JSON.parse(o.body) : null;
    if (url.includes('oauth2')) return reply(200, { access_token: 'T', expires_in: 3600 });
    assert.equal(o.headers.authorization, 'Bearer T');
    if (url.includes('messages:send')) {
      if (deadDevices.includes(body.message.token)) return reply(404);
      out.pushed.push([body.message.token, body.message.data.title]);
      return reply(200);
    }
    if (url.includes(':runQuery')) return reply(200, [{}]);
    const path = url.split('/documents/')[1];
    if (o.method === 'POST') {
      const id = `sentNotifications/${path.split('documentId=')[1]}`;
      if (db[id]) return reply(409);
      db[id] = body.fields;
      return reply(200);
    }
    if (o.method === 'PATCH') return (db[path.split('?')[0]] = body.fields), reply(200);
    if (o.method === 'DELETE') return delete db[path], out.deleted.push(path), reply(200);
    if (path.startsWith('pushTokens?')) return reply(200, { documents: Object.keys(db).filter((k) => k.startsWith('pushTokens/')).map((k) => ({ fields: db[k] })) });
    return db[path] ? reply(200, { fields: db[path] }) : reply(404);
  };
  return out;
}

const s = (stringValue) => ({ stringValue });
const plan = {
  settings: { timezone: 'Asia/Seoul', notify: { blocks: true, deadline: false, morning: false, academy: false } },
  fixedBlocks: [],
  tasks: [{ id: 't', title: '수학 숙제', done: false }],
  blocks: [{ id: 'b', taskId: 't', date: '2026-12-17', start: 26, end: 28, notifyBefore: 10 }], // 18:00 시작
};
const mkDb = () => ({
  'pushTokens/D1': { uid: s('u'), token: s('D1') },
  'pushTokens/D2': { uid: s('u'), token: s('D2') },
  'pushTokens/D3': { uid: s('계획없음'), token: s('D3') },
  'planners/u': { data: s(JSON.stringify(plan)) },
  'meta/notifier': { lastRun: { integerValue: String(at('17:48')) } },
});

test('시간이 되면 모든 기기에 한 번만 보내고, 없어진 기기는 지운다', async () => {
  const db = mkDb();
  const out = fakeGoogle(db, ['D2']);
  await run(sa, at('17:49'));
  assert.deepEqual(out.pushed, []);
  await run(sa, at('17:50'));
  assert.deepEqual(out.pushed, [['D1', '수학 숙제']]);
  assert.deepEqual(out.deleted, ['pushTokens/D2']);
  db['meta/notifier'] = { lastRun: { integerValue: String(at('17:48')) } }; // 다른 곳에서 또 돌아도
  await run(sa, at('17:52'));
  assert.equal(out.pushed.length, 1);
  assert.equal(db['meta/notifier'].lastRun.integerValue, String(at('17:52')));
});

test('30분 넘게 늦은 알림은 보내지 않는다', async () => {
  const out = fakeGoogle(mkDb());
  await run(sa, at('18:40'));
  assert.deepEqual(out.pushed, []);
});
