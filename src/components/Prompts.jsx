import { needSlots } from '../lib/progress.js';
import { useState } from 'react';
import Modal from './Modal.jsx';
import { Check } from './Fields.jsx';
import { STATUS, FIXED_TYPES, formatDate, subjectColor, uid } from '../lib/data.js';
import { ACADEMY_ITEMS, addAcademyTasks, markAcademyDone, academyToastText } from '../lib/academy.js';
import { NEWS } from '../lib/news.js';
import { findEarliestFree, durationLabel } from '../lib/blocks.js';

// 학원 수업이 끝났을 때: 복습 / 숙제 / 추가 공부 중 고른 할 일을 만든다 (블록은 만들지 않는다)
export function AcademyPrompt({ data, update, session, onClose, toast }) {
  const a = data.settings.academy;
  const [picks, setPicks] = useState({ review: !!a.review, homework: !!a.homework, extra: !!a.extra });
  const [always, setAlways] = useState(false);
  const fb = data.fixedBlocks.find((f) => f.id === session.fixedId);

  function add() {
    let made = [];
    update((d) => {
      made = addAcademyTasks(d, session.fixedId, session.date, picks);
      if (always) d.settings.academy = { ...d.settings.academy, ...picks, auto: true };
    });
    toast(academyToastText(session.label, made));
    onClose();
  }

  function skip() {
    update((d) => markAcademyDone(d, session.key, session.date));
    onClose();
  }

  return (
    <Modal
      title={`${session.label} 학원이 끝났어요`}
      onClose={skip}
      footer={
        <>
          <button className="btn" onClick={skip}>추가 안 함</button>
          <button className="btn primary" onClick={add} disabled={!picks.review && !picks.homework && !picks.extra}>
            할 일 추가
          </button>
        </>
      }
    >
      <p className="muted">
        {formatDate(session.date)} 수업에서 할 일을 골라 주세요. 고른 할 일이 할 일 목록에 추가되고, 시간표에는 넣지 않아요.
      </p>
      <div className="pick-list">
        {ACADEMY_ITEMS.map((it) => (
          <button
            type="button"
            key={it.key}
            className={'pick-row' + (picks[it.key] ? ' on' : '')}
            onClick={() => setPicks((p) => ({ ...p, [it.key]: !p[it.key] }))}
          >
            <span className="pick-box" aria-hidden="true" />
            <span className="pick-text">
              <b>{it.label}</b>
              <small>{session.label}-{it.suffix}</small>
            </span>
            {fb && fb.subjectId && <span className="dot" style={{ background: subjectColor(data, fb.subjectId) }} />}
          </button>
        ))}
      </div>
      <Check checked={always} onChange={setAlways}>다음부터 묻지 않고 이대로 자동 추가하기</Check>
    </Modal>
  );
}

// 어제 못 한 일(못 했음, 조금 남음)을 오늘 빈 시간에 넣기
export function carryOverCandidates(data, today) {
  const yesterday = (() => {
    const [y, m, d] = today.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  })();
  const tasks = {};
  for (const t of data.tasks) tasks[t.id] = t;
  const hasFuture = new Set(data.blocks.filter((b) => b.date >= today).map((b) => b.taskId));
  const seen = new Set();
  const out = [];
  for (const b of data.blocks) {
    if (b.date !== yesterday || (b.status !== 'partial' && b.status !== 'missed')) continue;
    const t = tasks[b.taskId];
    if (!t || t.done || hasFuture.has(t.id) || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push({ taskId: t.id, title: t.title, status: b.status, len: needSlots(data, t.id, b.end - b.start), deadline: t.deadline, subjectId: t.subjectId });
  }
  return out;
}

export function CarryOverPrompt({ data, update, items, today, nowSlot, onClose, toast, onPlaced }) {
  const [sel, setSel] = useState(() => Object.fromEntries(items.map((i) => [i.taskId, true])));

  function later() {
    update((d) => {
      d.settings.lastCarryCheck = today;
    });
    onClose();
  }

  function place() {
    const prevBlocks = data.blocks;
    const placed = [];
    const skipped = [];
    update((d) => {
      d.settings.lastCarryCheck = today;
      for (const it of items) {
        if (!sel[it.taskId]) continue;
        if (it.deadline && it.deadline < today) {
          skipped.push(it.title);
          continue;
        }
        const r = findEarliestFree(d, today, it.deadline || today, it.len, nowSlot, today);
        if (!r) {
          skipped.push(it.title);
          continue;
        }
        const id = uid();
        d.blocks.push({
          id,
          taskId: it.taskId,
          date: r.date,
          start: r.start,
          end: r.end,
          status: null,
          notifyBefore: d.settings.notify.defaultBefore ?? null,
        });
        placed.push({ id, date: r.date, start: r.start });
      }
    });
    let msg = placed.length ? `어제 못 한 일 ${placed.length}개를 빈 시간에 넣었어요.` : '넣을 수 있는 빈 시간이 없었어요.';
    if (skipped.length) msg += ` ${skipped.length}개는 마감일 전에 빈 시간이 없어서 못 넣었어요.`;
    toast(msg, skipped.length ? 'warn' : 'info', placed.length ? { label: '되돌리기', onClick: () => update((d) => { d.blocks = structuredClone(prevBlocks); }) } : null);
    if (placed.length) onPlaced(placed[0].date, placed[0].start, placed.map((p) => p.id));
    else onClose();
  }

  return (
    <Modal
      title="어제 못 한 일이 있어요"
      onClose={later}
      footer={
        <>
          <button className="btn" onClick={later}>나중에</button>
          <button className="btn primary" onClick={place} disabled={!Object.values(sel).some(Boolean)}>
            오늘 빈 시간에 넣기
          </button>
        </>
      }
    >
      <p className="muted">어제 "못 했음"이나 "조금 남음"으로 표시한 할 일이에요. 고른 할 일을 오늘 가장 빠른 빈 시간에 넣어 드려요.</p>
      <div className="pick-list">
        {items.map((it) => (
          <button
            type="button"
            key={it.taskId}
            className={'pick-row' + (sel[it.taskId] ? ' on' : '')}
            onClick={() => setSel((p) => ({ ...p, [it.taskId]: !p[it.taskId] }))}
          >
            <span className="pick-box" aria-hidden="true" />
            <span className="pick-text">
              <b>
                <span className="dot" style={{ background: subjectColor(data, it.subjectId) }} /> {it.title}
              </b>
              <small>
                어제 {STATUS[it.status].label} · {durationLabel(it.len)}
                {it.deadline ? ` · ${formatDate(it.deadline)} 마감` : ''}
              </small>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

// 새 소식 (한 번만 보인다)
export function NewsModal({ onClose }) {
  return (
    <Modal title={NEWS.title} onClose={onClose} footer={<button className="btn primary" onClick={onClose}>알겠어요</button>}>
      <div className="news-pic chips" aria-hidden="true">
        {FIXED_TYPES.map((t) => (
          <span key={t.value} className={'chip' + (t.value === 'study' ? ' on' : '')}>{t.label}</span>
        ))}
      </div>
      <ul className="news-list">{NEWS.points.map((p) => <li key={p}>{p}</li>)}</ul>
    </Modal>
  );
}
