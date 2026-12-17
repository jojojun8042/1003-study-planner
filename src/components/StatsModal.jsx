import { useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import { DAY_NAMES, NO_SUBJECT_COLOR, addDays, weekDays, formatDate, weekStartOf } from '../lib/data.js';
import { measuredByBlock } from '../lib/timer.js';

// 블록 하나의 "실제로 한 시간": 다 했음 = 전부, 조금 남음 = 절반, 못 했음/표시 안 함 = 0
function doneMinutes(b) {
  const m = (b.end - b.start) * 30;
  if (b.status === 'done') return m;
  if (b.status === 'partial') return m / 2;
  return 0;
}

const PARTS = [
  { key: 'am', label: '오전', sub: '5~12시', test: (h) => h >= 5 && h < 12 },
  { key: 'pm', label: '오후', sub: '12~18시', test: (h) => h >= 12 && h < 18 },
  { key: 'eve', label: '저녁', sub: '18~22시', test: (h) => h >= 18 && h < 22 },
  { key: 'night', label: '밤', sub: '22~5시', test: (h) => h >= 22 || h < 5 },
];

// 타이머 기록 분석 (끝낸 기록만)
function timerSummary(data, days) {
  const inWeek = new Set(days);
  const logs = (data.timeLogs || []).filter((l) => inWeek.has(l.date));
  const r = { logs: logs.length, study: 0, brk: 0, breaks: 0, segs: 0, longest: 0, parts: {}, bySubject: {}, plannedTimed: 0, measuredTimed: 0 };
  for (const p of PARTS) r.parts[p.key] = 0;
  const subj = {};
  for (const s of data.subjects) subj[s.id] = s;
  const blocks = {};
  for (const b of data.blocks) blocks[b.id] = b;
  const timedBlocks = new Set();
  for (const l of logs) {
    r.study += l.studyMs / 60000;
    r.brk += l.breakMs / 60000;
    r.breaks += l.breaks;
    // 과목이 없는 고정 일정은 일정 이름으로 나눈다
    const has = l.subjectId && subj[l.subjectId];
    const key = has ? l.subjectId : l.title ? 'fixed:' + l.title : '';
    const e = (r.bySubject[key] ||= { name: has ? has.name : l.title || '과목 없음', color: has ? has.color : NO_SUBJECT_COLOR, min: 0 });
    e.min += l.studyMs / 60000;
    for (const [k, s0, e0] of l.segs || []) {
      if (k !== 's') continue;
      r.segs++;
      r.longest = Math.max(r.longest, (e0 - s0) / 60000);
      // 공부 구간을 시간대별로 나눠 더한다
      let t = s0;
      while (t < e0) {
        const d = new Date(t);
        const next = Math.min(e0, new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime());
        const part = PARTS.find((p) => p.test(d.getHours()));
        r.parts[part.key] += (next - t) / 60000;
        t = next;
      }
    }
    if (blocks[l.blockId] && !timedBlocks.has(l.blockId)) {
      timedBlocks.add(l.blockId);
      r.plannedTimed += (blocks[l.blockId].end - blocks[l.blockId].start) * 30;
    }
    if (blocks[l.blockId]) r.measuredTimed += l.studyMs / 60000;
  }
  r.avgSeg = r.segs ? r.study / r.segs : 0;
  return r;
}

function summarize(data, weekStart) {
  const days = weekDays(weekStart);
  const measured = measuredByBlock(data);
  const inWeek = new Set(days);
  const tasks = {};
  for (const t of data.tasks) tasks[t.id] = t;
  const subj = {};
  for (const s of data.subjects) subj[s.id] = s;

  const res = {
    planned: 0,
    done: 0,
    counts: { done: 0, partial: 0, missed: 0, none: 0 },
    bySubject: {},
    byDay: days.map((d) => ({ date: d, planned: 0, done: 0 })),
    byCategory: {},
    finishedTasks: 0,
  };
  for (const b of data.blocks) {
    if (!inWeek.has(b.date)) continue;
    const t = tasks[b.taskId];
    if (!t) continue;
    const m = (b.end - b.start) * 30;
    // 타이머로 잰 블록은 잰 시간, 아니면 진행 상태로 짐작한 시간
    const dm = measured[b.id] ? measured[b.id] / 60000 : doneMinutes(b);
    res.planned += m;
    res.done += dm;
    res.counts[b.status || 'none']++;
    const key = t.subjectId && subj[t.subjectId] ? t.subjectId : '';
    const s = (res.bySubject[key] ||= {
      name: key ? subj[key].name : '과목 없음',
      color: key ? subj[key].color : NO_SUBJECT_COLOR,
      planned: 0,
      done: 0,
    });
    s.planned += m;
    s.done += dm;
    const di = days.indexOf(b.date);
    res.byDay[di].planned += m;
    res.byDay[di].done += dm;
    const cat = data.categories.find((c) => c.id === t.categoryId);
    const cn = cat ? cat.name : '기타';
    res.byCategory[cn] = (res.byCategory[cn] || 0) + dm;
  }
  res.finishedTasks = data.tasks.filter((t) => t.done && t.deadline && inWeek.has(t.deadline)).length;
  res.timer = timerSummary(data, days);
  return res;
}

const h = (min) => {
  const hh = Math.floor(min / 60);
  const mm = Math.round(min % 60);
  if (!hh && !mm) return '0분';
  return [hh ? `${hh}시간` : '', mm ? `${mm}분` : ''].filter(Boolean).join(' ');
};

export default function StatsModal({ data, today, onClose }) {
  const [ws, setWs] = useState(() => weekStartOf(today));
  const cur = useMemo(() => summarize(data, ws), [data, ws]);
  const prev = useMemo(() => summarize(data, addDays(ws, -7)), [data, ws]);
  const rate = cur.planned ? Math.round((cur.done / cur.planned) * 100) : 0;
  const diff = cur.done - prev.done;
  const subjects = Object.values(cur.bySubject).sort((a, b) => b.planned - a.planned);
  const maxSubj = Math.max(1, ...subjects.map((s) => s.planned));
  const maxDay = Math.max(1, ...cur.byDay.map((d) => d.planned));
  const marked = cur.counts.done + cur.counts.partial + cur.counts.missed;
  const cats = Object.entries(cur.byCategory).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const catTotal = cats.reduce((a, [, v]) => a + v, 0);

  return (
    <Modal title="주간 통계" onClose={onClose} wide>
      <div className="stats-week">
        <button className="btn icon-only" onClick={() => setWs(addDays(ws, -7))} aria-label="이전 주">
          <svg width="16" height="16" viewBox="0 0 16 16"><path d="M10 3.5L5.5 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <span>{formatDate(ws, false)} ~ {formatDate(addDays(ws, 6), false)}</span>
        <button className="btn icon-only" onClick={() => setWs(addDays(ws, 7))} aria-label="다음 주">
          <svg width="16" height="16" viewBox="0 0 16 16"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>

      {cur.planned === 0 ? (
        <>
          <p className="empty">이번 주에는 시간표에 넣은 할 일이 없어요.</p>
          {cur.timer.logs > 0 && <TimerSection t={cur.timer} prev={prev.timer} />}
        </>
      ) : (
        <>
          <div className="stat-tiles">
            <div className="tile">
              <span className="tile-label">실제로 한 시간</span>
              <b className="tile-val">{h(cur.done)}</b>
              <span className={'tile-sub ' + (diff > 0 ? 'up' : diff < 0 ? 'down' : '')}>
                지난주보다 {diff === 0 ? '같아요' : `${h(Math.abs(diff))} ${diff > 0 ? '늘었어요' : '줄었어요'}`}
              </span>
            </div>
            <div className="tile">
              <span className="tile-label">계획한 시간</span>
              <b className="tile-val">{h(cur.planned)}</b>
              <span className="tile-sub">블록 {cur.counts.done + cur.counts.partial + cur.counts.missed + cur.counts.none}개</span>
            </div>
            <div className="tile">
              <span className="tile-label">달성률</span>
              <b className="tile-val">{rate}%</b>
              <div className="tile-bar"><span style={{ width: rate + '%' }} /></div>
            </div>
          </div>

          <section className="stat-sec">
            <h3>요일별</h3>
            <div className="day-chart" role="img" aria-label="요일별 계획한 시간과 실제로 한 시간">
              {cur.byDay.map((d, i) => (
                <div key={d.date} className={'day-col' + (d.date === today ? ' today' : '')}>
                  <div className="day-bars">
                    <div className="bar plan" style={{ height: (d.planned / maxDay) * 100 + '%' }} title={`계획 ${h(d.planned)}`}>
                      <div className="bar done" style={{ height: d.planned ? (d.done / d.planned) * 100 + '%' : 0 }} title={`실제 ${h(d.done)}`} />
                    </div>
                  </div>
                  <span className="day-val">{d.done ? h(d.done).replace('시간', 'h').replace('분', 'm').replace(' ', '') : ''}</span>
                  <span className="day-name">{DAY_NAMES[i]}</span>
                </div>
              ))}
            </div>
            <div className="legend">
              <span><i className="lg plan" /> 계획</span>
              <span><i className="lg done" /> 실제로 한 시간</span>
            </div>
          </section>

          <section className="stat-sec">
            <h3>과목별</h3>
            <div className="subj-rows">
              {subjects.map((s) => (
                <div key={s.name} className="subj-row">
                  <span className="subj-name"><span className="dot" style={{ background: s.color }} />{s.name}</span>
                  <div className="subj-track">
                    <div className="subj-plan" style={{ width: (s.planned / maxSubj) * 100 + '%', background: s.color }}>
                      <div className="subj-done" style={{ width: s.planned ? (s.done / s.planned) * 100 + '%' : 0, background: s.color }} />
                    </div>
                  </div>
                  <span className="subj-val">{h(s.done)} / {h(s.planned)}</span>
                </div>
              ))}
            </div>
          </section>

          <TimerSection t={cur.timer} prev={prev.timer} />

          <section className="stat-sec two">
            <div>
              <h3>진행 상태</h3>
              <div className="st-chips">
                <span className="st-chip st-done">다 했음 {cur.counts.done}</span>
                <span className="st-chip st-partial">조금 남음 {cur.counts.partial}</span>
                <span className="st-chip st-missed">못 했음 {cur.counts.missed}</span>
                <span className="st-chip">표시 안 함 {cur.counts.none}</span>
              </div>
              {marked < cur.counts.none && <p className="muted small">진행 상태를 표시할수록 통계가 정확해져요.</p>}
            </div>
            <div>
              <h3>카테고리별 실제 시간</h3>
              {catTotal === 0 ? (
                <p className="muted small">아직 다 했음으로 표시한 블록이 없어요.</p>
              ) : (
                <div className="cat-rows">
                  {cats.map(([n, v]) => (
                    <div key={n} className="cat-row">
                      <span>{n}</span>
                      <b>{h(v)}</b>
                      <span className="muted">{Math.round((v / catTotal) * 100)}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
          {cur.finishedTasks > 0 && <p className="muted small">이번 주 마감인 할 일 중 {cur.finishedTasks}개를 끝냈어요.</p>}
        </>
      )}
    </Modal>
  );
}

function TimerSection({ t, prev }) {
  if (!t.logs) {
    return (
      <section className="stat-sec">
        <h3>타이머 기록</h3>
        <p className="muted small">이번 주에는 타이머로 잰 기록이 없어요. 블록을 열고 "공부 시작"을 누르면 집중한 시간과 쉰 시간이 여기에 쌓여요.</p>
      </section>
    );
  }
  const diff = t.study - prev.study;
  const maxPart = Math.max(1, ...Object.values(t.parts));
  const best = PARTS.reduce((a, p) => (t.parts[p.key] > t.parts[a.key] ? p : a), PARTS[0]);
  const subjects = Object.values(t.bySubject).sort((a, b) => b.min - a.min);
  const maxS = Math.max(1, ...subjects.map((s) => s.min));
  const ratio = t.plannedTimed ? Math.round((t.measuredTimed / t.plannedTimed) * 100) : 0;
  return (
    <section className="stat-sec timer-sec">
      <h3>타이머 기록</h3>
      <div className="stat-tiles four">
        <div className="tile dark">
          <span className="tile-label">집중한 시간</span>
          <b className="tile-val">{h(t.study)}</b>
          <span className={'tile-sub ' + (diff > 0 ? 'up' : diff < 0 ? 'down' : '')}>
            지난주보다 {diff === 0 ? '같아요' : `${h(Math.abs(diff))} ${diff > 0 ? '늘었어요' : '줄었어요'}`}
          </span>
        </div>
        <div className="tile">
          <span className="tile-label">쉰 시간</span>
          <b className="tile-val">{h(t.brk)}</b>
          <span className="tile-sub">쉬기 {t.breaks}번</span>
        </div>
        <div className="tile">
          <span className="tile-label">한 번에 집중</span>
          <b className="tile-val">평균 {h(t.avgSeg)}</b>
          <span className="tile-sub">가장 길게 {h(t.longest)}</span>
        </div>
        <div className="tile">
          <span className="tile-label">계획 대비</span>
          <b className="tile-val">{ratio}%</b>
          <span className="tile-sub">잰 블록 계획 {h(t.plannedTimed)}</span>
        </div>
      </div>
      <div className="stat-sec two">
        <div>
          <h4>시간대별 집중</h4>
          <div className="part-rows">
            {PARTS.map((p) => (
              <div key={p.key} className={'part-row' + (p.key === best.key && t.parts[p.key] > 0 ? ' best' : '')}>
                <span className="part-name">
                  {p.label}
                  <small>{p.sub}</small>
                </span>
                <div className="subj-track">
                  <div className="part-fill" style={{ width: (t.parts[p.key] / maxPart) * 100 + '%' }} />
                </div>
                <span className="subj-val">{h(t.parts[p.key])}</span>
              </div>
            ))}
          </div>
          {t.parts[best.key] > 0 && <p className="muted small">{best.label}에 가장 오래 집중했어요.</p>}
        </div>
        <div>
          <h4>과목별 집중</h4>
          <div className="subj-rows">
            {subjects.map((s) => (
              <div key={s.name} className="subj-row compact">
                <span className="subj-name">
                  <span className="dot" style={{ background: s.color }} />
                  {s.name}
                </span>
                <div className="subj-track">
                  <div className="part-fill" style={{ width: (s.min / maxS) * 100 + '%', background: s.color }} />
                </div>
                <span className="subj-val">{h(s.min)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
