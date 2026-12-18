// AI 자동 스케줄
// 실제 모델을 훈련하는 방식이 아니라, "AI 데이터에 추가"가 체크된 기록을 모아
// 과목/카테고리별로 잘 해낸 시간대와 실제로 걸린 시간을 분석해서 빈 시간에 배치한다.
import { needSlots } from './progress.js';
import { itemsOnDate, addDays, diffDays, SLOTS, slotLabel } from './data.js';

export const READY_COUNT = 50;
export const READY_WEEKS_COUNT = 20;

const SCORE = { done: 1, partial: 0.5, missed: 0 };

export function collectRecords(data) {
  const tasks = {};
  for (const t of data.tasks) tasks[t.id] = t;
  const out = [];
  for (const b of data.blocks) {
    const t = tasks[b.taskId];
    if (!t || !t.aiData || !b.status) continue;
    out.push({
      subjectId: t.subjectId || '',
      categoryId: t.categoryId || '',
      start: b.start,
      len: b.end - b.start,
      score: SCORE[b.status],
      date: b.date,
    });
  }
  return out;
}

export function readiness(records) {
  const n = records.length;
  let span = 0;
  if (n) {
    const dates = records.map((r) => r.date).sort();
    span = diffDays(dates[0], dates[dates.length - 1]) + 1;
  }
  const ready = n >= READY_COUNT || (span >= 28 && n >= READY_WEEKS_COUNT);
  return { n, span, ready };
}

function buildProfile(records) {
  const count = new Array(SLOTS).fill(0);
  const sum = new Array(SLOTS).fill(0);
  const lens = [];
  for (const r of records) {
    lens.push(r.len);
    for (let s = r.start; s < r.start + r.len && s < SLOTS; s++) {
      count[s] += 1;
      sum[s] += r.score;
    }
  }
  const max = Math.max(1, ...count);
  const value = count.map((c, s) => {
    const success = (sum[s] + 0.5) / (c + 1);
    return 0.6 * success + 0.4 * (c / max);
  });
  lens.sort((a, b) => a - b);
  const median = lens.length ? lens[Math.floor(lens.length / 2)] : 0;
  return { n: records.length, count, value, median };
}

export function analyze(records) {
  const byKey = {};
  const bySubject = {};
  for (const r of records) {
    (byKey[r.subjectId + '|' + r.categoryId] ||= []).push(r);
    (bySubject[r.subjectId] ||= []).push(r);
  }
  const profiles = { global: buildProfile(records), key: {}, subject: {} };
  for (const k in byKey) profiles.key[k] = buildProfile(byKey[k]);
  for (const k in bySubject) profiles.subject[k] = buildProfile(bySubject[k]);

  const used = profiles.global.count.map((c, i) => (c > 0 ? i : -1)).filter((i) => i >= 0);
  profiles.range = used.length ? [used[0], used[used.length - 1] + 1] : [2, 38];
  return profiles;
}

function profileFor(profiles, task) {
  const k = profiles.key[(task.subjectId || '') + '|' + (task.categoryId || '')];
  if (k && k.n >= 3) return k;
  const s = profiles.subject[task.subjectId || ''];
  if (s && s.n >= 3) return s;
  return profiles.global;
}

// 과목별로 가장 잘 해낸 시간대 요약
export function summary(data, profiles) {
  const out = [];
  for (const subj of data.subjects) {
    const p = profiles.subject[subj.id];
    if (!p || p.n < 3) continue;
    let best = -1;
    let bestV = -1;
    for (let s = 0; s < SLOTS - 1; s++) {
      if (p.count[s] === 0) continue;
      const v = (p.value[s] + p.value[s + 1]) / 2;
      if (v > bestV) {
        bestV = v;
        best = s;
      }
    }
    if (best >= 0) {
      out.push({
        subject: subj,
        time: `${slotLabel(best)}~${slotLabel(best + 2)}`,
        minutes: p.median * 30,
      });
    }
  }
  return out;
}

// 할 일 자동 배치 제안
export function suggest(data, today, nowSlot) {
  const records = collectRecords(data);
  const profiles = analyze(records);
  const [lo, hi] = profiles.range;

  const futureTaskIds = new Set(data.blocks.filter((b) => b.date >= today).map((b) => b.taskId));
  const targets = data.tasks
    .filter((t) => !t.done && t.deadline && t.deadline >= today && !futureTaskIds.has(t.id))
    .sort((a, b) => (a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0));

  const occupied = {};
  const occ = (date) => {
    if (!occupied[date]) {
      const arr = new Array(SLOTS).fill(false);
      for (const it of itemsOnDate(data, date)) for (let s = it.start; s < it.end; s++) arr[s] = true;
      occupied[date] = arr;
    }
    return occupied[date];
  };

  const proposals = [];
  for (const task of targets) {
    const prof = profileFor(profiles, task);
    // 할 일에 필요한 시간이 정해져 있으면 그 길이로 (일부 했으면 남은 만큼), 없으면 평소 공부 길이로
    const len = Math.min(SLOTS, needSlots(data, task.id, Math.min(6, Math.max(1, prof.median || 2))));
    const span = Math.min(14, diffDays(today, task.deadline));
    let best = null;
    for (let off = 0; off <= span; off++) {
      const date = addDays(today, off);
      const o = occ(date);
      const minStart = off === 0 ? Math.max(lo, Math.ceil(nowSlot)) : lo;
      for (let s = minStart; s + len <= hi; s++) {
        let free = true;
        let v = 0;
        for (let i = s; i < s + len; i++) {
          if (o[i]) {
            free = false;
            break;
          }
          v += prof.value[i];
        }
        if (!free) continue;
        const score = v / len + 0.15 * (1 - off / (span + 1));
        if (!best || score > best.score) best = { date, start: s, end: s + len, score };
      }
    }
    if (best) {
      const o = occ(best.date);
      for (let i = best.start; i < best.end; i++) o[i] = true;
      proposals.push({ taskId: task.id, ...best });
    } else {
      proposals.push({ taskId: task.id, date: null });
    }
  }
  return proposals;
}
