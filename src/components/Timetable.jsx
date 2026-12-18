import { needSlots, rateColor } from '../lib/progress.js';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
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
  fixedColor,
} from '../lib/data.js';
import { layoutDay } from '../lib/layout.js';
import { taskDrag, swallowNextClick } from '../lib/dnd.js';

const LONG_PRESS_MS = 250;
// 탭을 오가도 시간표 스크롤 위치를 기억한다
const savedScroll = { top: null, rowH: 0 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const Timetable = forwardRef(function Timetable(
  {
    data,
    days,
    today,
    rowH,
    isMobile,
    onTapEmpty,
    onOpenItem,
    onChangeItem,
    onDropTask,
    onToggleLock,
    onLockedDrag,
    onSwipe,
    carry,
    flashIds,
    slideDir,
  },
  ref,
) {
  const scrollRef = useRef(null);
  const colsRef = useRef(null);
  const drag = useRef(null);
  const [ghost, setGhost] = useState(null);
  const [dropGhost, setDropGhost] = useState(null);
  const [now, setNow] = useState(nowSlotPosition());

  // 이벤트 핸들러가 항상 최신 값을 보도록
  const live = useRef({});
  live.current = { days, rowH, onTapEmpty, onOpenItem, onChangeItem, onLockedDrag, onSwipe };

  // App에서 쓰는 기능: 손가락 위치 → 날짜/칸, 자동 스크롤, 특정 시간으로 스크롤
  useImperativeHandle(ref, () => ({
    pointToSlot(x, y, len = 1) {
      const el = colsRef.current;
      const sc = scrollRef.current;
      if (!el || !sc) return null;
      const r = el.getBoundingClientRect();
      const v = sc.getBoundingClientRect();
      if (x < r.left || x > r.right || y < Math.max(r.top, v.top) || y > Math.min(r.bottom, v.bottom)) return null;
      const n = live.current.days.length;
      const dayIdx = clamp(Math.floor(((x - r.left) / r.width) * n), 0, n - 1);
      const start = clamp(Math.floor((y - r.top) / live.current.rowH), 0, SLOTS - len);
      return { date: live.current.days[dayIdx], dayIdx, start };
    },
    edgeScroll(y, onTick) {
      edgeScroll(y, onTick);
    },
    scrollToSlot(slot) {
      const el = scrollRef.current;
      if (el) el.scrollTo({ top: Math.max(0, slot - 2) * live.current.rowH, behavior: 'smooth' });
    },
  }));

  // 폰: 시간표를 좌우로 밀면 다음 날/전날
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !isMobile) return;
    let st = null;
    const onStart = (e) => {
      if (e.touches.length !== 1) return (st = null);
      st = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    };
    const onEnd = (e) => {
      if (!st) return;
      const d = drag.current;
      const t = e.changedTouches[0];
      const dx = t.clientX - st.x;
      const dy = t.clientY - st.y;
      const fast = Date.now() - st.t < 700;
      st = null;
      if (d && d.active) return;
      if (fast && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8) {
        live.current.onSwipe && live.current.onSwipe(dx < 0 ? 'next' : 'prev');
      }
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchend', onEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchend', onEnd);
    };
  }, [isMobile]);

  useEffect(() => {
    const t = setInterval(() => setNow(nowSlotPosition()), 30000);
    return () => clearInterval(t);
  }, []);

  // 처음 열 때는 현재 시간 근처(오늘이 없으면 07:00)로, 탭을 오갔다 돌아오면 보던 위치로 스크롤
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (savedScroll.top != null && savedScroll.rowH === rowH) el.scrollTop = savedScroll.top;
    else el.scrollTop = Math.max(0, days.includes(today) ? now - 2 : 4) * rowH;
    const onScroll = () => {
      savedScroll.top = el.scrollTop;
      savedScroll.rowH = rowH;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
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
    const timer = data.timer || null;
    return { tasks, subjects, cats, fixed, timer, data };
  }, [data]);

  const rawColumns = useMemo(() => {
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
          { ...moving, start: ghost.start, end: ghost.end, dragging: true, invalid: ghost.invalid, follow: ghost.follow || 0 },
        ];
      }
    }
    return per;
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
    return item.kind === 'block' || !!lookups.fixed[item.id];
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
      // 시간표 안에서의 처음 위치 (스크롤돼도 끈 거리를 정확히 재려고)
      cy0: e.clientY - colsRef.current.getBoundingClientRect().top,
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
    edgeScroll(null);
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
    } else if (d.type === 'locked') {
      if (!d.warned) {
        d.warned = true;
        live.current.onLockedDrag && live.current.onLockedDrag();
      }
      return;
    } else {
      const it = d.item;
      if (d.type === 'move') {
        const len = it.end - it.start;
        // 잡은 위치와 상관없이, 실제로 끈 거리만큼 30분 단위로 움직인다
        const rowH = live.current.rowH;
        const moved = y - colsRef.current.getBoundingClientRect().top - d.cy0;
        const delta = Math.round(moved / rowH);
        const start = clamp(it.start + delta, 0, SLOTS - len);
        // 블록은 손을 부드럽게 따라가고, 놓일 자리는 따로 표시한다
        const follow = clamp(it.start * rowH + moved, 0, (SLOTS - len) * rowH) - start * rowH;
        const dayIdx = canChangeDay(it) ? dayAt(x) : d.dayIdx;
        const task = it.kind === 'block' ? lookups.tasks[it.taskId] : null;
        const invalid = !!(task && task.deadline && live.current.days[dayIdx] > task.deadline);
        g = { uid: it.uid, dayIdx, start, end: start + len, invalid, follow };
      } else if (d.type === 'resize-top') {
        g = { uid: it.uid, dayIdx: d.dayIdx, start: clamp(slotAt(y, true), 0, it.end - 1), end: it.end };
      } else {
        g = { uid: it.uid, dayIdx: d.dayIdx, start: it.start, end: clamp(slotAt(y, true), it.start + 1, SLOTS) };
      }
    }
    d.cur = g;
    setGhost(g);
  }

  // 화면 위/아래 끝에 가까이 가면 천천히 스크롤한다.
  // 끝에 가까울수록 조금 더 빠르지만 최대 속도를 낮게 잡았다. 손가락을 가만히 두어도 계속 움직인다.
  const edge = useRef({ y: null, raf: 0, onTick: null });
  function edgeScroll(y, onTick) {
    const e = edge.current;
    e.y = y;
    e.onTick = onTick || null;
    if (y == null) {
      cancelAnimationFrame(e.raf);
      e.raf = 0;
      return;
    }
    if (!e.raf) e.raf = requestAnimationFrame(edgeStep);
  }
  function edgeStep() {
    const e = edge.current;
    e.raf = 0;
    const el = scrollRef.current;
    if (e.y == null || !el) return;
    const r = el.getBoundingClientRect();
    const zone = 72;
    const top = r.top + 44; // 요일 줄 아래부터
    let v = 0;
    if (e.y < top + zone) v = -Math.min(1, (top + zone - e.y) / zone);
    else if (e.y > r.bottom - zone) v = Math.min(1, (e.y - (r.bottom - zone)) / zone);
    if (v) {
      const before = el.scrollTop;
      el.scrollTop += v * Math.abs(v) * 5 + Math.sign(v) * 0.6;
      if (el.scrollTop !== before && e.onTick) e.onTick();
    }
    e.raf = requestAnimationFrame(edgeStep);
  }

  function onMove(e) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const dist = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
    if (!d.active) {
      // 길게 누르기 전에 움직이면 스크롤로 본다
      if (dist > 10) {
        cleanup();
        setGhost(null);
      }
      return;
    }
    if (!d.moved && dist < 4) return;
    d.moved = true;
    d.lx = e.clientX;
    d.ly = e.clientY;
    edgeScroll(e.clientY, () => drag.current === d && updateGhost(d, d.lx, d.ly));
    updateGhost(d, e.clientX, e.clientY);
  }

  function tap(d) {
    const { days: ds, onOpenItem: open, onTapEmpty: create } = live.current;
    if (d.touch) swallowNextClick();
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
    if (d.type === 'locked' && d.moved) return;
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

  // 할 일 목록에서 들고 온 블록이 놓일 자리
  let carryPreview = null;
  if (carry && colsRef.current) {
    const task = lookups.tasks[carry.taskId];
    const r = colsRef.current.getBoundingClientRect();
    if (task && carry.x >= r.left && carry.x <= r.right && carry.y >= r.top && carry.y <= r.bottom) {
      const n = days.length;
      const dayIdx = clamp(Math.floor(((carry.x - r.left) / r.width) * n), 0, n - 1);
      const start = clamp(Math.floor((carry.y - r.top) / rowH), 0, SLOTS - carry.len);
      const subj = lookups.subjects[task.subjectId];
      carryPreview = {
        dayIdx,
        start,
        len: carry.len,
        title: task.title,
        color: subj ? subj.color : NO_SUBJECT_COLOR,
        invalid: !!(task.deadline && days[dayIdx] > task.deadline),
      };
    }
  }

  // 놓일 자리 미리보기를 시간표 항목처럼 끼워 넣는다 → 고정 일정과 겹치면 반반씩 나란히 보인다
  const pv = carryPreview
    ? { ...carryPreview, end: carryPreview.start + carryPreview.len }
    : dropGhost
      ? dropGhost
      : null;
  const columns = rawColumns.map((list, i) =>
    layoutDay(
      pv && pv.dayIdx === i
        ? [...list, { uid: '__preview', kind: 'preview', start: pv.start, end: pv.end, title: pv.title, color: pv.color, invalid: pv.invalid }]
        : list,
    ),
  );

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
                  const task = taskDrag.taskId ? lookups.tasks[taskDrag.taskId] : null;
                  const dlen = task ? needSlots(data, task.id) : 1;
                  const start = clamp(slotAt(e.clientY), 0, SLOTS - dlen);
                  const subj = task && lookups.subjects[task.subjectId];
                  const invalid = !!(task && task.deadline && days[i] > task.deadline);
                  if (!dropGhost || dropGhost.dayIdx !== i || dropGhost.start !== start) {
                    setDropGhost({ dayIdx: i, start, end: start + dlen, color: subj ? subj.color : NO_SUBJECT_COLOR, invalid, title: task ? task.title : '' });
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
                    handle={it.end - it.start === 1 ? (isMobile ? 6 : 4) : handle}
                    gapR={isMobile ? 8 : 2}
                    lookups={lookups}
                    flash={!!(flashIds && flashIds.includes(it.id))}
                    onToggleLock={onToggleLock}
                    onDown={(e, part) => {
                      e.stopPropagation();
                      const fb = it.kind === 'fixed' ? lookups.fixed[it.id] : null;
                      const locked = fb && fb.locked !== false;
                      begin(e, {
                        type: locked
                          ? 'locked'
                          : part === 'top'
                            ? 'resize-top'
                            : part === 'bottom'
                              ? 'resize-bottom'
                              : 'move',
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
});

export default Timetable;

const LockIcon = ({ open }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <rect x="2.2" y="5.2" width="7.6" height="5.6" rx="1.3" fill="currentColor" stroke="none" />
    {open ? <path d="M4 5.2V3.6a2 2 0 0 1 3.9-.6" /> : <path d="M4 5.2V3.8a2 2 0 0 1 4 0v1.4" />}
  </svg>
);

// 블록 가로 위치: 칸 오른쪽에 여백을 남겨 답답하지 않게 (나란히 있으면 맨 오른쪽 블록에만)
function geom(it, gapR) {
  const last = it.col === it.cols - 1;
  return {
    left: `calc(${(it.col / it.cols) * 100}% + 2px)`,
    width: `calc(${100 / it.cols}% - ${last ? 2 + gapR : 4}px)`,
  };
}

function BlockView({ it, rowH, handle, lookups, onDown, flash, onToggleLock, gapR = 10 }) {
  if (it.kind === 'preview') {
    return (
      <div
        className={'blk preview' + (it.invalid ? ' invalid-pv' : '')}
        style={{
          top: it.start * rowH + 1,
          height: (it.end - it.start) * rowH - 2,
          ...geom(it, gapR),
          background: it.invalid ? undefined : it.color,
          color: it.invalid ? undefined : textColorFor(it.color),
        }}
      >
        <div className="blk-in">
          <div className="blk-title">{it.invalid ? '마감일 뒤예요' : it.title}</div>
          {!it.invalid && <div className="blk-meta">{slotLabel(it.start)}~{slotLabel(it.end)}</div>}
        </div>
      </div>
    );
  }
  const len = it.end - it.start;
  const height = len * rowH - 2;
  let bg = FIXED_COLOR;
  let cat = '';
  let subject = '';
  let memo = '';
  const fb = it.kind === 'fixed' ? lookups.fixed[it.id] : null;
  const locked = !!fb && fb.locked !== false;
  if (fb) {
    memo = fb.memo || '';
    const fc = fixedColor(lookups.data, fb);
    if (fc) bg = fc;
  }
  if (it.kind === 'block') {
    const task = lookups.tasks[it.taskId];
    memo = (task && task.memo) || '';
    const subj = task && lookups.subjects[task.subjectId];
    bg = subj ? subj.color : NO_SUBJECT_COLOR;
    subject = subj ? subj.name : '';
    const c = task && lookups.cats[task.categoryId];
    cat = c ? c.name : '';
  }
  const fg = it.kind === 'fixed' && !fixedColor(lookups.data, fb) ? '#ffffff' : textColorFor(bg);
  // 고정 일정은 매주 나오므로 재고 있는 날짜에만 표시한다
  const timing = lookups.timer && lookups.timer.blockId === it.id && (it.kind === 'block' || it.date === lookups.timer.date);
  const cls = [
    'blk',
    it.kind,
    it.status ? 'st-' + it.status : '',
    it.dragging ? 'dragging' : '',
    it.invalid ? 'invalid' : '',
    len === 1 ? 'short' : '',
    it.cols > 1 ? 'split' : '',
    flash ? 'flash' : '',
    locked ? 'locked' : '',
    timing ? 'timing' : '',
  ].join(' ');

  const box = {
    top: it.start * rowH + 1,
    height,
    ...geom(it, gapR),
  };
  return (
    <>
    {it.dragging && it.follow ? <div className={'blk-landing' + (it.invalid ? ' invalid' : '')} style={box} /> : null}
    <div
      className={cls}
      style={{
        top: it.start * rowH + 1,
        transform: it.dragging && it.follow ? `translateY(${it.follow}px)` : undefined,
        height,
        ...geom(it, gapR),
        background: bg,
        color: fg,
      }}
      onPointerDown={(e) => onDown(e, 'body')}
      title={`${it.title} ${slotLabel(it.start)}~${slotLabel(it.end)}`}
    >
      {it.status && <span className="blk-stripe" style={{ background: it.progress ? rateColor(it.progress) : STATUS[it.status].color }} />}
      {timing && <span className={'blk-live' + (lookups.timer.state === 'break' ? ' rest' : '')}>{lookups.timer.state === 'break' ? '쉬는 중' : '측정 중'}</span>}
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
        {memo && len >= 3 && <div className="blk-memo">{memo}</div>}
        {it.status && len >= 2 && <div className="blk-status">{STATUS[it.status].label}{it.progress ? ` ${it.progress}%` : ''}</div>}
      </div>
      {it.dragging && (
        <div className="blk-drag-time">
          {slotLabel(it.start)}~{slotLabel(it.end)}
        </div>
      )}
      {fb && (
        <button
          className={'blk-lock' + (locked ? '' : ' open')}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleLock(it.id);
          }}
          aria-label={locked ? '잠금 풀기' : '잠그기'}
          title={locked ? '잠금을 풀면 옮기거나 길이를 바꿀 수 있어요' : '다시 잠그기'}
        >
          <LockIcon open={!locked} />
        </button>
      )}
      {!locked && (
        <>
          <div className="blk-h h-top" style={{ height: handle }} onPointerDown={(e) => onDown(e, 'top')} />
          <div className="blk-h h-bottom" style={{ height: handle }} onPointerDown={(e) => onDown(e, 'bottom')} />
        </>
      )}
    </div>
    </>
  );
}
