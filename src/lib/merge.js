// 세 갈래 합치기: base에서 mine으로 바뀐 것만 골라 theirs에 얹는다.
// - 여러 기기에서 동시에 고친 내용을 합칠 때: merge3(마지막으로 맞춘 내용, 내 내용, 서버 내용)
// - 되돌릴 때: merge3(바꾼 뒤, 바꾸기 전, 지금)
// id가 있는 목록은 항목별로, 객체는 칸별로 합친다. 같은 칸을 둘 다 고쳤으면 mine이 남고, 어느 쪽이든 지운 항목은 지운다.
const ATOMIC = new Set(['timer']);
const SPAN = ['date', 'start', 'end'];

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isIdList = (x) => Array.isArray(x) && x.every((v) => isObj(v) && v.id !== undefined);

export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const ka = Object.keys(a).filter((k) => a[k] !== undefined);
  const kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
}

export function merge3(base, mine, theirs) {
  if (same(mine, base)) return theirs;
  if (same(theirs, base) || same(mine, theirs)) return mine;
  if (isIdList(mine) && isIdList(theirs) && mine.length + theirs.length) return mergeList(isIdList(base) ? base : [], mine, theirs);
  if (isObj(mine) && isObj(theirs)) return mergeObject(isObj(base) ? base : {}, mine, theirs);
  return mine;
}

function mergeObject(base, mine, theirs) {
  const out = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const v = ATOMIC.has(k) ? (same(mine[k], base[k]) ? theirs[k] : mine[k]) : merge3(base[k], mine[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  // 날짜, 시작, 끝이 서로 다른 기기의 값으로 섞이면 안 된다
  if (mine.start !== undefined && SPAN.some((k) => !same(mine[k], base[k]))) {
    for (const k of SPAN) if (mine[k] !== undefined) out[k] = mine[k];
  }
  return out;
}

function mergeList(base, mine, theirs) {
  const by = (list) => new Map(list.map((x) => [x.id, x]));
  const [b, m, t] = [by(base), by(mine), by(theirs)];
  const common = (list, other) => list.filter((x) => other.has(x.id)).map((x) => x.id);
  const reordered = !same(common(mine, b), common(base, m));
  const ids = new Set([...(reordered ? mine : theirs), ...(reordered ? theirs : mine)].map((x) => x.id));
  const out = [];
  for (const id of ids) {
    if (m.has(id) && t.has(id)) out.push(merge3(b.get(id), m.get(id), t.get(id)));
    else if (!b.has(id)) out.push(m.get(id) || t.get(id));
  }
  return out;
}
