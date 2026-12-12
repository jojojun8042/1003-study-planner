// 한 요일 안에서 겹치는 블록을 나란히 배치하기 위한 계산
// 반환값의 각 항목에 col(몇 번째 열), cols(그 묶음이 몇 열로 나뉘는지)가 붙는다
export function layoutDay(items) {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const result = [];
  let cluster = [];
  let colsEnd = [];
  let clusterEnd = -1;

  const flush = () => {
    const n = colsEnd.length;
    for (const c of cluster) c.cols = n;
    cluster = [];
    colsEnd = [];
  };

  for (const it of sorted) {
    if (cluster.length && it.start >= clusterEnd) flush();
    let col = colsEnd.findIndex((e) => e <= it.start);
    if (col === -1) {
      col = colsEnd.length;
      colsEnd.push(it.end);
    } else {
      colsEnd[col] = it.end;
    }
    const o = { ...it, col, cols: 1 };
    cluster.push(o);
    result.push(o);
    clusterEnd = cluster.length === 1 ? it.end : Math.max(clusterEnd, it.end);
  }
  flush();
  return result;
}

// [start, end) 구간과 겹치는 항목들의 제목 목록
export function findConflicts(items, start, end, excludeUid) {
  return items
    .filter((it) => it.uid !== excludeUid && it.start < end && start < it.end)
    .map((it) => it.title);
}
