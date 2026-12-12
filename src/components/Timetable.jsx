import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SLOTS,
  DAY_NAMES,
  FIXED_COLOR,
  NO_SUBJECT_COLOR,
  STATUS,
  itemsOnDate,
  slotLabel,
  weekdayIndex,
  formatDate,
  nowSlotPosition,
  textColorFor,
} from '../lib/data.js';
import { layoutDay } from '../lib/layout.js';
import { taskDrag } from '../lib/dnd.js';

const LONG_PRESS_MS = 380;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export default function Timetable({
  data,
  days,
  today,
  rowH,
  isMobile,
  onTapEmpty,
  onOpenItem,
  onChangeItem,
  onDropTask,
  slideDir,
}) {
  const scrollRef = useRef(null);
  const colsRef = useRef(null);
  const drag = useRef(null);
  const [ghost, setGhost] = useState(null);
  const [dropGhost, setDropGhost] = useState(null);
  const [now, setNow] = useState(nowSlotPosition());

  // 이벤트 핸들러가 항상 최신 값을 보도록
  const live = useRef({});
  live.current = { days, rowH, onTapEmpty, onOpenItem, onChangeItem };

  useEffect(() => {
    const t = setInterval(() => setNow(nowSlotPosition()), 30000);
    return () => clearInterval(t);
  }, []);

  // 처음 열 때 현재 시간 근처로 스크롤
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const target = days.includes(today) ? now - 2 : 3;
    el.scrollTop = Math.max(0, target) * rowH;
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 터치로 끄는 동안 화면이 스크롤되지 않게 막는다
  useEffect(() => {
    const onTouchMove = (e) => {
      const d = drag.current;
      if (d && d.active && d.touch) e.preventDefault();
    };
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => window.removeEventListener('touchmove', onTouchMove);
  }, []);

  const lookups = useMemo(() => {
    const tasks = {};
    for (const t of data.tasks) tasks[t.id] = t;
    const subjects = {};
    for (const s of data.subjects) subjects[s.id] = s;
    const cats = {};
    for (const c of data.categories) cats[c.id] = c;
    const fixed = {};
    for (const f of data.fixedBlocks) fixed[f.id] = f;
    return { tasks, subjects, cats, fixed };
  }, [data]);

  const columns = useMemo(() => {
    const per = days.map((d) => itemsOnDate(data, d));
    if (ghost && ghost.uid) {
      let moving = null;
      per.forEach((list, i) => {
        const idx = list.findIndex((x) => x.uid === ghost.uid);
        if (idx >= 0) {
          moving = list[idx];
          per[i] = list.filter((_, j) => j !== idx);
        }
      });
      if (moving) {
        per[ghost.dayIdx] = [
          ...per[ghost.dayIdx],
          { ...moving, start: ghost.start, end: ghost.end, dragging: true, invalid: ghost.invalid },
        ];
      }
    }
    return per.map((list) => layoutDay(list));
  }, [data, days, ghost]);

  function slotAt(clientY, round) {
    const r = colsRef.current.getBoundingClientRect();
    const y = (clientY - r.top) / live.current.rowH;
    return round ? Math.round(y) : Math.floor(y);
  }

  function dayAt(clientX) {
    const r = colsRef.current.getBoundingClientRect();
    const n = live.current.days.length;
    return clamp(Math.floor(((clientX - r.left) / r.width) * n), 0, n - 1);
  }

  function canChangeDay(item) {
    if (live.current.days.length < 2) return false;
    if (item.kind === 'block') return true;
    const fb = lookups.fixed[item.id];
    return !!fb && fb.days.length === 1;
  }

  function begin(e, info) {
    if (e.button !== undefined && e.button !== 0) return;
    if (drag.current) return;
    const touch = e.pointerType === 'touch';
    const d = {
      ...info,
      pointerId: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      slot0: clamp(slotAt(e.clientY), 0, SLOTS - 1),
      touch,
      active: !touch,
      moved: false,
      timer: null,
      cur: null,
    };
    if (touch) {
      d.timer = setTimeout(() => {
        d.active = true;
        if (navigator.vibrate) navigator.vibrate(12);
        // 길게 누르면 바로 표시
        d.moved = true;
        updateGhost(d, d.x0, d.y0);
      }, LONG_PRESS_MS);
    }
    d.handlers = { move: onMove, up: onUp, cancel: onCancel };
    drag.current = d;
    window.addEventListener('pointermove', d.handlers.move);
    window.addEventListener('pointerup', d.handlers.up);
    window.addEventListener('pointercancel', d.handlers.cancel);
  }

  function cleanup() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.timer) clearTimeout(d.timer);
    window.removeEventListener('pointermove', d.handlers.move);
    window.removeEventListener('pointerup', d.handlers.up);
    window.removeEventListener('pointercancel', d.handlers.cancel);
  }

  function updateGhost(d, x, y) {
    let g = null;
    if (d.type === 'create') {
      const b = clamp(slotAt(y), 0, SLOTS - 1);
      g = { create: true, dayIdx: d.dayIdx, start: Math.min(d.slot0, b), end: Math.max(d.slot0, b) + 1 };
    } else {
      const it = d.item;
      if (d.type === 'move') {
        const len = it.end - it.start;
        const delta = slotAt(y) - slotAt(d.y0);
        const start = clamp(it.start + delta, 0, SLOTS - len);
        const dayIdx = canChangeDay(it) ? dayAt(x) : d.dayIdx;
        const task = it.kind === 'block' ? lookups.tasks[it.taskId] : null;
        const invalid = !!(task && task.deadline && live.current.days[dayIdx] > task.deadline);
        g = { uid: it.uid, dayIdx, start, end: start + len, invalid };
      } else if (d.type === 'resize-top') {
        g = { uid: it.uid, dayIdx: d.dayIdx, start: clamp(slotAt(y, true), 0, it.end - 1), end: it.end };
      } else {
        g = { uid: it.uid, dayIdx: d.dayIdx, start: it.start, end: clamp(slotAt(y, true), it.start + 1, SLOTS) };
      }
    }
    d.cur = g;
    setGhost(g);
  }

  function autoScroll(y) {
    const el = scrollRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (y < r.top + 70) el.scrollTop -= 14;
    else if (y > r.bottom - 40) el.scrollTop += 14;
  }

  function onMove(e) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const dist = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
    if (!d.active) {
      // 길게 누르기 전에 움직이면 스크롤로 본다
      if (dist > 8) {
        cleanup();
        setGhost(null);
      }
      return;
    }
    if (!d.moved && dist < 4) return;
    d.moved = true;
    autoScroll(e.clientY);
    updateGhost(d, e.clientX, e.clientY);
  }

  function tap(d) {
    const { days: ds, onOpenItem: open, onTapEmpty: create } = live.current;
    if (d.item) open(d.item);
    else create(ds[d.dayIdx], d.slot0, d.slot0 + 1);
  }

  function onUp(e) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    cleanup();
    setGhost(null);
    const dist = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
    if (!d.active) {
      if (dist <= 8) tap(d);
      return;
    }
    const g = d.cur;
    if (!d.moved || !g) {
      tap(d);
      return;
    }
    const { days: ds, onTapEmpty: create, onChangeItem: change } = live.current;
    if (g.create) {
      create(ds[g.dayIdx], g.start, g.end);
      return;
    }
    const it = d.item;
    const date = ds[g.dayIdx];
    if (date === it.date && g.start === it.start && g.end === it.end) {
      if (d.touch) tap(d);
      return;
    }
    change(it, { date, start: g.start, end: g.end });
  }

  function onCancel(e) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    cleanup();
    setGhost(null);
  }

  useEffect(() => () => cleanup(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const todayIdx = days.indexOf(today);
  const handle = isMobile ? 11 : 7;

  return (
    <div className="tt" ref={scrollRef} data-tour="timetable" onContextMenu={(e) => e.preventDefault()}>
      <div className={'tt-grid' + (days.length > 1 ? ' week' : '')} style={{ '--n': days.length, '--row': rowH + 'px' }}>
        <div className="tt-head">
          <div className="tt-corner" />
          {days.map((d) => (
            <div key={d} className={'tt-dayhead' + (d === today ? ' today' : '') + (slideDir ? ' slide-' + slideDir : '')}>
              <span className="dn">{DAY_NAMES[weekdayIndex(d)]}</span>
              <span className="dd">{formatDate(d, false)}</span>
            </div>
          ))}
        </div>
        <div className="tt-body">
          <div className="tt-times">
            {Array.from({ length: SLOTS }, (_, i) => (
              <div key={i} className={'tt-time' + (i % 2 === 0 ? ' hour' : '')} style={{ height: rowH }}>
                {slotLabel(i)}
              </div>
            ))}
          </div>
          <div
            className="tt-cols"
            ref={colsRef}
            onDragLeave={(e) => {
              if (!colsRef.current.contains(e.relatedTarget)) setDropGhost(null);
            }}
          >
            {columns.map((items, i) => (
              <div
                key={days[i]}
                className={'tt-col' + (i === todayIdx ? ' today' : '') + (slideDir ? ' slide-' + slideDir : '')}
                onPointerDown={(e) => begin(e, { type: 'create', dayIdx: i })}
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes('text/task-id')) return;
                  e.preventDefault();
                  const start = Math.min(clamp(slotAt(e.clientY), 0, SLOTS - 1), SLOTS - 2);
                  const task = taskDrag.taskId ? lookups.tasks[taskDrag.taskId] : null;
                  const subj = task && lookups.subjects[task.subjectId];
                  const invalid = !!(task && task.deadline && days[i] > task.deadline);
                  if (!dropGhost || dropGhost.dayIdx !== i || dropGhost.start !== start) {
                    setDropGhost({ dayIdx: i, start, end: start + 2, color: subj ? subj.color : NO_SUBJECT_COLOR, invalid, title: task ? task.title : '' });
                  }
                }}
                onDrop={(e) => {
                  setDropGhost(null);
                  const id = e.dataTransfer.getData('text/task-id');
                  if (id) {
                    e.preventDefault();
                    onDropTask(id, days[i], clamp(slotAt(e.clientY), 0, SLOTS - 1));
                  }
                }}
              >
                {items.map((it) => (
                  <BlockView
                    key={it.uid}
                    it={it}
                    rowH={rowH}
                    handle={handle}
                    lookups={lookups}
                    onDown={(e, part) => {
                      e.stopPropagation();
                      begin(e, {
                        type: part === 'top' ? 'resize-top' : part === 'bottom' ? 'resize-bottom' : 'move',
                        item: it,
                        dayIdx: i,
                      });
                    }}
                  />
                ))}
                {ghost && ghost.create && ghost.dayIdx === i && (
                  <div
                    className="tt-ghost"
                    style={{ top: ghost.start * rowH + 1, height: (ghost.end - ghost.start) * rowH - 2 }}
                  >
                    {slotLabel(ghost.start)}~{slotLabel(ghost.end)}
                  </div>
                )}
                {dropGhost && dropGhost.dayIdx === i && (
                  <div
                    className={'tt-drop' + (dropGhost.invalid ? ' invalid' : '')}
                    style={{
                      top: dropGhost.start * rowH + 1,
                      height: (dropGhost.end - dropGhost.start) * rowH - 2,
                      background: dropGhost.invalid ? undefined : dropGhost.color,
                    }}
                  >
                    {dropGhost.invalid ? '마감일 뒤예요' : `${dropGhost.title} ${slotLabel(dropGhost.start)}~${slotLabel(dropGhost.end)}`}
                  </div>
                )}
                {i === todayIdx && now >= 0 && now < SLOTS && (
                  <div className="tt-now" style={{ top: now * rowH }} />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function BlockView({ it, rowH, handle, lookups, onDown }) {
  const len = it.end - it.start;
  const height = len * rowH - 2;
  let bg = FIXED_COLOR;
  let cat = '';
  let subject = '';
  if (it.kind === 'block') {
    const task = lookups.tasks[it.taskId];
    const subj = task && lookups.subjects[task.subjectId];
    bg = subj ? subj.color : NO_SUBJECT_COLOR;
    subject = subj ? subj.name : '';
    const c = task && lookups.cats[task.categoryId];
    cat = c ? c.name : '';
  }
  const fg = it.kind === 'fixed' ? '#ffffff' : textColorFor(bg);
  const cls = [
    'blk',
    it.kind,
    it.status ? 'st-' + it.status : '',
    it.dragging ? 'dragging' : '',
    it.invalid ? 'invalid' : '',
    len === 1 ? 'short' : '',
    it.cols > 1 ? 'split' : '',
  ].join(' ');

  return (
    <div
      className={cls}
      style={{
        top: it.start * rowH + 1,
        height,
        left: `calc(${(it.col / it.cols) * 100}% + 2px)`,
        width: `calc(${100 / it.cols}% - 4px)`,
        background: bg,
        color: fg,
      }}
      onPointerDown={(e) => onDown(e, 'body')}
      title={`${it.title} ${slotLabel(it.start)}~${slotLabel(it.end)}`}
    >
      {it.status && <span className="blk-stripe" style={{ background: STATUS[it.status].color }} />}
      <div className="blk-in">
        <div className="blk-title">
          {cat && <span className="blk-cat">{cat}</span>}
          {it.title}
        </div>
        {len >= 2 && (
          <div className="blk-meta">
            {slotLabel(it.start)}~{slotLabel(it.end)}
            {subject ? ` · ${subject}` : ''}
            {it.kind === 'fixed' ? ' · 고정' : ''}
          </div>
        )}
        {it.status && len >= 2 && <div className="blk-status">{STATUS[it.status].label}</div>}
      </div>
      <div className="blk-h h-top" style={{ height: handle }} onPointerDown={(e) => onDown(e, 'top')} />
      <div className="blk-h h-bottom" style={{ height: handle }} onPointerDown={(e) => onDown(e, 'bottom')} />
    </div>
  );
}
