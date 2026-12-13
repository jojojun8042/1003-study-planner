import { useState } from 'react';
import { defaultSubjectColor, SLOTS, uid } from '../lib/data.js';
import { Select, TimeField, DurationField } from './Pickers.jsx';

export function Field({ label, children, hint }) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

// 시작/끝 시간 (스크롤 휠)
export function TimeRange({ start, end, onChange }) {
  return (
    <div className="row2">
      <TimeField
        label="시작"
        slot={start}
        onChange={(s) => onChange(Math.min(s, SLOTS - 1), end <= s ? Math.min(SLOTS, s + 1) : end)}
      />
      <TimeField label="끝" slot={end % SLOTS} isEnd onChange={(e) => onChange(start, e)} />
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
          <Select
            title="과목"
            value={value || ''}
            onChange={onChange}
            options={[{ value: '', label: '과목 없음', color: null }, ...visible.map((x) => ({ value: x.id, label: x.name, color: x.color }))]}
          />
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

// 필요한 시간 (스크롤 휠)
export function DurationSelect({ value, onChange, hint }) {
  return <DurationField value={value} onChange={onChange} hint={hint} />;
}

export function StartSelect({ value, onChange, label = '시작 시간' }) {
  return <TimeField label={label} slot={value} onChange={(s) => onChange(Math.min(s, SLOTS - 1))} />;
}
