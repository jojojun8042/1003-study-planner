import { useState } from 'react';
import { defaultSubjectColor, SLOTS, slotLabel, uid } from '../lib/data.js';

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

function slotOptionLabel(i) {
  if (i >= SLOTS) return `${slotLabel(i)} (다음날)`;
  if (i >= 38) return `${slotLabel(i)} (새벽)`;
  return slotLabel(i);
}

export function TimeRange({ start, end, onChange }) {
  return (
    <div className="row2">
      <Field label="시작">
        <select
          value={start}
          onChange={(e) => {
            const s = Number(e.target.value);
            onChange(s, end <= s ? Math.min(SLOTS, s + 1) : end);
          }}
        >
          {Array.from({ length: SLOTS }, (_, i) => (
            <option key={i} value={i}>{slotOptionLabel(i)}</option>
          ))}
        </select>
      </Field>
      <Field label="끝">
        <select value={end} onChange={(e) => onChange(start, Number(e.target.value))}>
          {Array.from({ length: SLOTS }, (_, i) => i + 1)
            .filter((i) => i > start)
            .map((i) => (
              <option key={i} value={i}>{slotOptionLabel(i)}</option>
            ))}
        </select>
      </Field>
    </div>
  );
}

// 과목 선택 + 바로 새 과목 추가
export function SubjectSelect({ data, update, value, onChange }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const visible = data.subjects.filter((s) => !s.hidden || s.id === value);

  const add = () => {
    const n = name.trim();
    if (!n) return;
    const exists = data.subjects.find((s) => s.name === n);
    if (exists) {
      update((d) => {
        const s = d.subjects.find((x) => x.id === exists.id);
        if (s) s.hidden = false;
      });
      onChange(exists.id);
    } else {
      const id = uid();
      const color = defaultSubjectColor(data.subjects.length);
      update((d) => {
        d.subjects.push({ id, name: n, color, hidden: false });
      });
      onChange(id);
    }
    setName('');
    setAdding(false);
  };

  return (
    <Field label="과목">
      {adding ? (
        <div className="inline-add">
          <input
            autoFocus
            value={name}
            placeholder="새 과목 이름"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
          <button type="button" className="btn small primary" onClick={add}>추가</button>
          <button type="button" className="btn small" onClick={() => setAdding(false)}>취소</button>
        </div>
      ) : (
        <div className="inline-add">
          <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
            <option value="">과목 없음</option>
            {visible.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <button type="button" className="btn small" onClick={() => setAdding(true)}>새 과목</button>
        </div>
      )}
    </Field>
  );
}

export function CategorySelect({ data, value, onChange }) {
  return (
    <Field label="카테고리">
      <div className="chips">
        {data.categories.map((c) => (
          <button
            type="button"
            key={c.id}
            className={'chip' + (value === c.id ? ' on' : '')}
            onClick={() => onChange(value === c.id ? '' : c.id)}
          >
            {c.name}
          </button>
        ))}
      </div>
    </Field>
  );
}

export function Check({ checked, onChange, children }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

// 필요한 시간 (30분 단위)
export function DurationSelect({ value, onChange, hint }) {
  return (
    <Field label="필요한 시간" hint={hint}>
      <select value={value || ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
        <option value="">정하지 않음</option>
        {Array.from({ length: 16 }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            {Math.floor(n / 2) ? `${Math.floor(n / 2)}시간` : ''}
            {Math.floor(n / 2) && n % 2 ? ' ' : ''}
            {n % 2 ? '30분' : ''}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function StartSelect({ value, onChange, label = '시작 시간' }) {
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {Array.from({ length: SLOTS }, (_, i) => (
          <option key={i} value={i}>{slotOptionLabel(i)}</option>
        ))}
      </select>
    </Field>
  );
}
