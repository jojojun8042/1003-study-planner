import { useBackClose } from '../lib/back.js';
import { useSheetDrag } from '../lib/sheetDrag.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SLOTS, DAY_NAMES, weekdayIndex, addDays, todayKey } from '../lib/data.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const isMobileView = () => window.matchMedia('(max-width: 760px)').matches;

// ---------------------------------------------------------------
// 고르는 창: 폰에서는 아래에서 올라오는 작은 창, PC에서는 버튼 아래 팝업
// ---------------------------------------------------------------
export function PickerSheet({ open, onClose, title, anchor, children, footer, wide }) {
  const [pos, setPos] = useState(null);
  useBackClose(!!open, onClose);
  const { dy, closing, grab, style } = useSheetDrag(onClose);
  const mobile = isMobileView();

  useLayoutEffect(() => {
    if (!open || mobile || !anchor) return;
    const r = anchor.getBoundingClientRect();
    const width = Math.max(r.width, wide ? 320 : 260);
    const left = clamp(r.left, 8, window.innerWidth - width - 8);
    const below = window.innerHeight - r.bottom;
    setPos(below > 360 || below > r.top ? { top: r.bottom + 6, left, width } : { bottom: window.innerHeight - r.top + 6, left, width });
  }, [open, mobile, anchor, wide]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      className={'psheet-back' + (mobile ? ' mobile' : '') + (closing ? ' closing' : '')}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      style={mobile && dy ? { background: `rgba(17, 22, 33, ${Math.max(0, 0.38 - dy / 900)})` } : undefined}
    >
      <div className={'psheet' + (mobile ? ' mobile' : '')} style={mobile ? style : pos || { visibility: 'hidden' }} role="dialog" aria-label={title}>
        <div className="modal-grab" {...grab}>
          {mobile && <div className="sheet-handle" aria-hidden="true" />}
          {title && <div className="psheet-head">{title}</div>}
        </div>
        <div className="psheet-body">{children}</div>
        {footer && <div className="psheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

const Chevron = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="chev">
    <path d="M3.5 5.5L7 9l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CheckMark = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3.5 8.4l3 3 6-6.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// 고르는 버튼 (모든 선택 칸의 공통 모양)
function PickButton({ children, onClick, btnRef, placeholder, small, ariaLabel }) {
  return (
    <button type="button" ref={btnRef} className={'pick-btn' + (small ? ' small' : '')} onClick={onClick} aria-label={ariaLabel}>
      <span className={'pick-val' + (placeholder ? ' placeholder' : '')}>{children}</span>
      <Chevron />
    </button>
  );
}

// ---------------------------------------------------------------
// 목록에서 하나 고르기
// options: [{ value, label, color?, sub? }]
// ---------------------------------------------------------------
export function Select({ value, onChange, options, title, placeholder = '선택', small, ariaLabel }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  const cur = options.find((o) => o.value === value);
  return (
    <>
      <PickButton btnRef={btn} onClick={() => setOpen(true)} placeholder={!cur} small={small} ariaLabel={ariaLabel || title}>
        {cur && cur.color && <span className="dot" style={{ background: cur.color }} />}
        {cur ? cur.label : placeholder}
      </PickButton>
      <PickerSheet open={open} onClose={() => setOpen(false)} title={title} anchor={btn.current}>
        <div className="opt-list" role="listbox">
          {options.map((o) => (
            <button
              type="button"
              key={String(o.value)}
              role="option"
              aria-selected={o.value === value}
              className={'opt' + (o.value === value ? ' on' : '')}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
            >
              {o.color !== undefined && <span className="dot" style={{ background: o.color || 'transparent', boxShadow: o.color ? undefined : 'inset 0 0 0 1.5px #c3c8d0' }} />}
              <span className="opt-text">
                <span className="opt-label">{o.label}</span>
                {o.sub && <span className="opt-sub">{o.sub}</span>}
              </span>
              <span className="opt-check">{o.value === value && <CheckMark />}</span>
            </button>
          ))}
        </div>
      </PickerSheet>
    </>
  );
}

// ---------------------------------------------------------------
// 휠: 위아래로 굴려서 고르기
// ---------------------------------------------------------------
const ITEM = 44;

export function Wheel({ items, value, onChange, label }) {
  const ref = useRef(null);
  const settle = useRef(null);
  const scrolling = useRef(false);
  const idx = Math.max(0, items.findIndex((i) => i.value === value));
  const [pos, setPos] = useState(idx * ITEM);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || scrolling.current) return;
    if (Math.abs(el.scrollTop - idx * ITEM) > ITEM / 2) {
      el.scrollTop = idx * ITEM;
      setPos(idx * ITEM);
    }
  }, [idx]);

  useEffect(() => () => clearTimeout(settle.current), []);

  function onScroll() {
    const el = ref.current;
    setPos(el.scrollTop);
    scrolling.current = true;
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      scrolling.current = false;
      const i = clamp(Math.round(el.scrollTop / ITEM), 0, items.length - 1);
      if (Math.abs(el.scrollTop - i * ITEM) > 1) el.scrollTo({ top: i * ITEM, behavior: 'smooth' });
      if (items[i].value !== value) onChange(items[i].value);
    }, 120);
  }

  return (
    <div className="wheel" aria-label={label}>
      <div className="wheel-scroll" ref={ref} onScroll={onScroll}>
        <div className="wheel-pad" />
        {items.map((it, i) => {
          const d = Math.abs(i * ITEM - pos) / ITEM;
          return (
            <div
              key={String(it.value)}
              className={'wheel-item' + (d < 0.5 ? ' on' : '')}
              style={{ opacity: Math.max(0.2, 1 - d * 0.4), transform: `scale(${Math.max(0.78, 1 - d * 0.09)})` }}
              onClick={() => ref.current.scrollTo({ top: i * ITEM, behavior: 'smooth' })}
            >
              {it.label}
            </div>
          );
        })}
        <div className="wheel-pad" />
      </div>
    </div>
  );
}

const AMPM = [
  { value: 'am', label: '오전' },
  { value: 'pm', label: '오후' },
];
const HOURS12 = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));

function splitMinutes(total) {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return { ampm: h < 12 ? 'am' : 'pm', h12: h % 12 || 12, m };
}

function joinMinutes(ampm, h12, m) {
  return ((h12 % 12) + (ampm === 'pm' ? 12 : 0)) * 60 + m;
}

export function timeText(total) {
  const { ampm, h12, m } = splitMinutes(total);
  return `${ampm === 'am' ? '오전' : '오후'} ${h12}:${String(m).padStart(2, '0')}`;
}

// 시간표 칸(slot)으로 시간 고르기 (분은 00, 30)
// isEnd: 끝 시간이면 다음날 05:00(=48칸)까지 고를 수 있다
export function slotToText(slot) {
  return timeText((300 + slot * 30) % 1440);
}

export function TimeField({ label, slot, onChange, isEnd }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  const total = (300 + slot * 30) % 1440;
  const { ampm, h12, m } = splitMinutes(total);

  function apply(a, h, mm) {
    const min = joinMinutes(a, h, mm);
    let s = (((min - 300) % 1440) + 1440) % 1440 / 30;
    if (isEnd && s === 0) s = SLOTS;
    onChange(s);
  }

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <PickButton btnRef={btn} onClick={() => setOpen(true)} ariaLabel={label}>
        {timeText(total)}
      </PickButton>
      <PickerSheet
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        anchor={btn.current}
        wide
        footer={<button type="button" className="btn primary wide-btn" onClick={() => setOpen(false)}>완료</button>}
      >
        <div className="wheels">
          <Wheel items={AMPM} value={ampm} onChange={(v) => apply(v, h12, m)} label="오전/오후" />
          <Wheel items={HOURS12} value={h12} onChange={(v) => apply(ampm, v, m)} label="시" />
          <span className="wheel-colon">:</span>
          <Wheel items={[{ value: 0, label: '00' }, { value: 30, label: '30' }]} value={m >= 30 ? 30 : 0} onChange={(v) => apply(ampm, h12, v)} label="분" />
        </div>
      </PickerSheet>
    </div>
  );
}

// "HH:MM" 문자열로 시각 고르기 (설정의 알림 시각, 5분 단위)
export function ClockField({ label, value, onChange }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  const [hh, mm] = (value || '07:00').split(':').map(Number);
  const { ampm, h12 } = splitMinutes(hh * 60);
  const m5 = Math.round(mm / 5) * 5 % 60;
  const MIN5 = Array.from({ length: 12 }, (_, i) => ({ value: i * 5, label: String(i * 5).padStart(2, '0') }));

  function apply(a, h, m) {
    const t = joinMinutes(a, h, m);
    onChange(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
  }

  return (
    <>
      <PickButton btnRef={btn} onClick={() => setOpen(true)} small ariaLabel={label}>
        {timeText(hh * 60 + mm)}
      </PickButton>
      <PickerSheet
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        anchor={btn.current}
        wide
        footer={<button type="button" className="btn primary wide-btn" onClick={() => setOpen(false)}>완료</button>}
      >
        <div className="wheels">
          <Wheel items={AMPM} value={ampm} onChange={(v) => apply(v, h12, m5)} label="오전/오후" />
          <Wheel items={HOURS12} value={h12} onChange={(v) => apply(ampm, v, m5)} label="시" />
          <span className="wheel-colon">:</span>
          <Wheel items={MIN5} value={m5} onChange={(v) => apply(ampm, h12, v)} label="분" />
        </div>
      </PickerSheet>
    </>
  );
}

// 필요한 시간 고르기 (칸 수, 30분 단위). null = 정하지 않음
export function durationText(slots) {
  if (!slots) return '정하지 않음';
  const h = Math.floor(slots / 2);
  return [h ? `${h}시간` : '', slots % 2 ? '30분' : ''].filter(Boolean).join(' ');
}

export function DurationField({ label = '필요한 시간', value, onChange, hint }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  const h = value ? Math.floor(value / 2) : 1;
  const half = value ? value % 2 : 0;
  const HOURS = Array.from({ length: 9 }, (_, i) => ({ value: i, label: `${i}시간` }));
  const MINS = [
    { value: 0, label: '00분' },
    { value: 1, label: '30분' },
  ];
  const apply = (hh, hf) => onChange(Math.max(1, hh * 2 + hf));

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <PickButton btnRef={btn} onClick={() => setOpen(true)} placeholder={!value} ariaLabel={label}>
        {durationText(value)}
      </PickButton>
      {hint && <span className="field-hint">{hint}</span>}
      <PickerSheet
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        anchor={btn.current}
        wide
        footer={
          <div className="row-btns stretch">
            <button
              type="button"
              className="btn"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              정하지 않음
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                if (!value) apply(h, half);
                setOpen(false);
              }}
            >
              완료
            </button>
          </div>
        }
      >
        <div className="wheels">
          <Wheel items={HOURS} value={h} onChange={(v) => apply(v, half)} label="시간" />
          <Wheel items={MINS} value={half} onChange={(v) => apply(h, v)} label="분" />
        </div>
      </PickerSheet>
    </div>
  );
}

// ---------------------------------------------------------------
// 달력
// ---------------------------------------------------------------
export function dateText(key) {
  if (!key) return '';
  const [y, m, d] = key.split('-').map(Number);
  const thisYear = new Date().getFullYear();
  return `${y !== thisYear ? y + '년 ' : ''}${m}월 ${d}일 (${DAY_NAMES[weekdayIndex(key)]})`;
}

function monthDays(year, month) {
  // month: 1~12, 월요일부터 시작하는 6주 칸
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const start = addDays(first, -weekdayIndex(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function Calendar({ value, onChange, mark }) {
  const base = value || todayKey();
  const [ym, setYm] = useState(() => base.slice(0, 7));
  const [y, m] = ym.split('-').map(Number);
  const today = todayKey();
  const days = monthDays(y, m);
  const shift = (n) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setYm(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  };
  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="이전 달">
          <svg width="16" height="16" viewBox="0 0 16 16"><path d="M10 3.5L5.5 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <span className="cal-title">{y}년 {m}월</span>
        <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label="다음 달">
          <svg width="16" height="16" viewBox="0 0 16 16"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <div className="cal-grid">
        {DAY_NAMES.map((n, i) => (
          <span key={n} className={'cal-dn' + (i === 5 ? ' sat' : i === 6 ? ' sun' : '')}>{n}</span>
        ))}
        {days.map((d) => {
          const out = d.slice(0, 7) !== ym;
          const wd = weekdayIndex(d);
          return (
            <button
              type="button"
              key={d}
              className={[
                'cal-day',
                out ? 'out' : '',
                d === today ? 'today' : '',
                d === value ? 'on' : '',
                d === mark ? 'mark' : '',
                wd === 5 ? 'sat' : wd === 6 ? 'sun' : '',
              ].join(' ')}
              onClick={() => onChange(d)}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DateField({ label, value, onChange, allowEmpty, mark, hint }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <PickButton btnRef={btn} onClick={() => setOpen(true)} placeholder={!value} ariaLabel={label}>
        {value ? dateText(value) : '정하지 않음'}
      </PickButton>
      {hint && <span className="field-hint">{hint}</span>}
      <PickerSheet
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        anchor={btn.current}
        wide
        footer={
          <div className="row-btns stretch">
            {allowEmpty && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
              >
                지우기
              </button>
            )}
            <button
              type="button"
              className="btn"
              onClick={() => {
                onChange(todayKey());
                setOpen(false);
              }}
            >
              오늘
            </button>
          </div>
        }
      >
        <Calendar
          value={value}
          mark={mark}
          onChange={(d) => {
            onChange(d);
            setOpen(false);
          }}
        />
      </PickerSheet>
    </div>
  );
}
