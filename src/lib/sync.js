// 화면의 데이터와 서버의 데이터를 맞춘다. 저장할 때는 늘 서버의 지금 내용에 내가 바꾼 것만 얹는다.
// load(): 서버 내용, commit(fn): 서버 내용을 fn으로 바꿔 저장하고 저장된 내용을 돌려준다
// draft: 아직 서버에 저장하지 못한 내용을 이 기기에 남겨 두는 곳 { get, set }
import { merge3, same } from './merge.js';

const ASLEEP_MS = 3 * 60000;

export function createSync({ load, commit, draft, onData = () => {}, now = Date.now }) {
  let base = null; // 마지막으로 확인한 서버 내용
  let local = null; // 화면에 보이는 내용
  let dirty = false;
  let fresh = false; // 화면이 서버 내용과 맞는지 (기기가 잠들었다 깨면 false)
  let beatAt = now();
  let saving = null;
  let missed = false;

  function show(d) {
    local = d;
    onData(d);
  }

  function receive(remote) {
    if (saving) {
      missed = true;
      return;
    }
    const next = dirty ? merge3(base, local, remote) : remote;
    base = remote;
    dirty = !same(next, remote);
    fresh = true;
    beatAt = now();
    if (!local || !same(local, next)) show(next);
  }

  // 오래 멈춰 있었으면 잠든 것으로 본다
  function isFresh() {
    if (now() - beatAt > ASLEEP_MS) fresh = false;
    return fresh;
  }

  async function reload() {
    const first = !local;
    let remote;
    try {
      remote = await load();
    } catch (e) {
      return e;
    }
    const left = first && !local ? draft.get() : null;
    if (left) {
      base = left.base;
      local = left.local;
      dirty = true;
      const next = merge3(base, local, remote);
      base = remote;
      dirty = !same(next, remote);
      if (!dirty) draft.set(null);
      fresh = true;
      beatAt = now();
      show(next);
    } else receive(remote);
    return null;
  }

  function update(fn) {
    if (!local) return false;
    const d = structuredClone(local);
    fn(d);
    dirty = true;
    show(d);
    return true;
  }

  // 저장이 끝났으면 true, 실패했으면 false. 저장하는 동안 더 바꾼 것이 있으면 이어서 저장한다.
  async function run() {
    while (dirty) {
      const sent = local;
      const from = base;
      draft.set({ base: from, local: sent });
      let saved;
      try {
        saved = await commit((remote) => merge3(from, sent, remote));
      } catch {
        return false;
      }
      const next = merge3(sent, local, saved);
      base = saved;
      dirty = !same(next, saved);
      fresh = true;
      beatAt = now();
      if (!same(local, next)) show(next);
    }
    draft.set(null);
    return true;
  }

  function flush() {
    if (!local || (!dirty && !saving)) return Promise.resolve(true);
    if (!saving) {
      saving = run().finally(() => {
        saving = null;
        if (missed) {
          missed = false;
          reload();
        }
      });
    }
    return saving;
  }

  return {
    get: () => local,
    isDirty: () => dirty,
    isFresh,
    beat: () => isFresh() && (beatAt = now()),
    stale: () => {
      fresh = false;
    },
    receive,
    reload,
    update,
    flush,
    // 화면을 떠날 때: 저장을 시작하고, 못 끝낼 때를 대비해 이 기기에도 남긴다
    leave: () => {
      if (dirty) draft.set({ base, local });
      return flush();
    },
  };
}
