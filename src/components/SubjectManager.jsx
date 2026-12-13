import { useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { COLOR_FAMILIES, defaultSubjectColor, uid } from '../lib/data.js';

export default function SubjectManager({ data, update, onClose, toast }) {
  const [tab, setTab] = useState('subjects');
  return (
    <Modal title="과목과 카테고리" onClose={onClose}>
      <div className="seg">
        <button className={tab === 'subjects' ? 'on' : ''} onClick={() => setTab('subjects')}>과목</button>
        <button className={tab === 'categories' ? 'on' : ''} onClick={() => setTab('categories')}>카테고리</button>
      </div>
      {tab === 'subjects' ? (
        <Subjects data={data} update={update} toast={toast} />
      ) : (
        <Categories data={data} update={update} toast={toast} />
      )}
    </Modal>
  );
}

const GripIcon = () => (
  <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true">
    <g fill="currentColor">
      <circle cx="3" cy="3" r="1.4" /><circle cx="9" cy="3" r="1.4" />
      <circle cx="3" cy="8" r="1.4" /><circle cx="9" cy="8" r="1.4" />
      <circle cx="3" cy="13" r="1.4" /><circle cx="9" cy="13" r="1.4" />
    </g>
  </svg>
);

// 손잡이를 끌어서 순서를 바꾸는 목록 (마우스, 터치 모두)
function SortableList({ items, onReorder, renderRow }) {
  const [order, setOrder] = useState(null);
  const [dragId, setDragId] = useState(null);
  const rowRefs = useRef({});
  const shown = order ? order.map((id) => items.find((x) => x.id === id)).filter(Boolean) : items;

  function start(e, id) {
    e.preventDefault();
    let cur = items.map((x) => x.id);
    setOrder(cur);
    setDragId(id);
    const move = (ev) => {
      const y = ev.clientY;
      const from = cur.indexOf(id);
      let to = from;
      cur.forEach((oid, i) => {
        const el = rowRefs.current[oid];
        if (!el || oid === id) return;
        const r = el.getBoundingClientRect();
        const mid = r.top + r.height / 2;
        if (i < from && y < mid) to = Math.min(to, i);
        if (i > from && y > mid) to = Math.max(to, i);
      });
      if (to !== from) {
        cur = [...cur];
        cur.splice(from, 1);
        cur.splice(to, 0, id);
        setOrder(cur);
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setOrder(null);
      setDragId(null);
      onReorder(cur);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  return (
    <div className="mgr-list">
      {shown.map((item) => (
        <div
          key={item.id}
          className={'mgr-row' + (dragId === item.id ? ' dragging' : '')}
          ref={(el) => (rowRefs.current[item.id] = el)}
        >
          <span className="grip" onPointerDown={(e) => start(e, item.id)} title="끌어서 순서 바꾸기" aria-label="끌어서 순서 바꾸기">
            <GripIcon />
          </span>
          {renderRow(item)}
        </div>
      ))}
    </div>
  );
}

// 무지개 순서 기본색 12개 → 누르면 진한 색부터 연한 색까지 10단계
export function ColorPicker({ value, onChange }) {
  const initial = Math.max(0, COLOR_FAMILIES.findIndex((f) => f.shades.includes(value)));
  const [family, setFamily] = useState(initial);
  return (
    <div className="picker">
      <div className="picker-base">
        {COLOR_FAMILIES.map((f, i) => (
          <button
            key={f.name}
            className={'swatch round' + (i === family ? ' on' : '')}
            style={{ background: f.shades[4] }}
            onClick={() => setFamily(i)}
            title={f.name}
            aria-label={f.name}
          />
        ))}
      </div>
      <div className="picker-shades">
        {COLOR_FAMILIES[family].shades.map((c, i) => (
          <button
            key={c}
            className={'shade' + (c === value ? ' on' : '')}
            style={{ background: c }}
            onClick={() => onChange(c)}
            aria-label={`${COLOR_FAMILIES[family].name} ${i + 1}단계`}
          />
        ))}
      </div>
      <div className="picker-foot">
        <span>진한 색</span>
        <span>연한 색</span>
      </div>
    </div>
  );
}

function Subjects({ data, update, toast }) {
  const [name, setName] = useState('');
  const [openColor, setOpenColor] = useState(null);
  const visible = data.subjects.filter((s) => !s.hidden);
  const hidden = data.subjects.filter((s) => s.hidden);

  function add() {
    const n = name.trim();
    if (!n) return;
    if (data.subjects.some((s) => s.name === n && !s.hidden)) {
      toast('같은 이름의 과목이 이미 있어요.', 'warn');
      return;
    }
    update((d) => {
      d.subjects.push({ id: uid(), name: n, color: defaultSubjectColor(d.subjects.length), hidden: false });
    });
    setName('');
  }

  function patch(id, p) {
    update((d) => {
      const s = d.subjects.find((x) => x.id === id);
      if (s) Object.assign(s, p);
    });
  }

  function remove(s) {
    const used = data.tasks.some((t) => t.subjectId === s.id);
    update((d) => {
      if (used) {
        const x = d.subjects.find((y) => y.id === s.id);
        if (x) x.hidden = true;
      } else {
        d.subjects = d.subjects.filter((y) => y.id !== s.id);
      }
    });
    toast(used ? `'${s.name}' 과목을 숨겼어요. 이미 넣은 블록의 색은 그대로 남아요.` : `'${s.name}' 과목을 삭제했어요.`);
  }

  function reorder(ids) {
    update((d) => {
      const vis = ids.map((id) => d.subjects.find((s) => s.id === id)).filter(Boolean);
      d.subjects = [...vis, ...d.subjects.filter((s) => s.hidden)];
    });
  }

  return (
    <div className="mgr">
      <div className="inline-add">
        <input
          value={name}
          placeholder="새 과목 이름 (예: 수학)"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn primary" onClick={add}>추가</button>
      </div>
      {visible.length === 0 && <p className="empty">아직 과목이 없어요. 과목을 추가하면 블록이 과목 색으로 칠해져요.</p>}
      <SortableList
        items={visible}
        onReorder={reorder}
        renderRow={(s) => (
          <>
            <button
              className="swatch"
              style={{ background: s.color }}
              onClick={() => setOpenColor(openColor === s.id ? null : s.id)}
              aria-label="색 바꾸기"
            />
            <input className="mgr-name" value={s.name} onChange={(e) => patch(s.id, { name: e.target.value })} />
            <button className="btn small danger-text" onClick={() => remove(s)}>삭제</button>
            {openColor === s.id && <ColorPicker value={s.color} onChange={(c) => patch(s.id, { color: c })} />}
          </>
        )}
      />
      {visible.length > 1 && <p className="muted small">왼쪽 손잡이를 끌어서 순서를 바꿀 수 있어요.</p>}
      {hidden.length > 0 && (
        <div className="mgr-hidden">
          <span className="field-label">숨긴 과목</span>
          {hidden.map((s) => (
            <div key={s.id} className="mgr-row">
              <span className="swatch static" style={{ background: s.color }} />
              <span className="mgr-name static">{s.name}</span>
              <button className="btn small" onClick={() => patch(s.id, { hidden: false })}>다시 보이기</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Categories({ data, update, toast }) {
  const [name, setName] = useState('');

  function add() {
    const n = name.trim();
    if (!n) return;
    update((d) => {
      d.categories.push({ id: uid(), name: n });
    });
    setName('');
  }

  function remove(c) {
    update((d) => {
      d.categories = d.categories.filter((x) => x.id !== c.id);
      for (const t of d.tasks) if (t.categoryId === c.id) t.categoryId = '';
    });
    toast(`'${c.name}' 카테고리를 삭제했어요.`);
  }

  function reorder(ids) {
    update((d) => {
      d.categories = ids.map((id) => d.categories.find((c) => c.id === id)).filter(Boolean);
    });
  }

  return (
    <div className="mgr">
      <div className="inline-add">
        <input
          value={name}
          placeholder="새 카테고리 이름"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn primary" onClick={add}>추가</button>
      </div>
      <SortableList
        items={data.categories}
        onReorder={reorder}
        renderRow={(c) => (
          <>
            <input
              className="mgr-name"
              value={c.name}
              onChange={(e) =>
                update((d) => {
                  const x = d.categories.find((y) => y.id === c.id);
                  if (x) x.name = e.target.value;
                })
              }
            />
            <button className="btn small danger-text" onClick={() => remove(c)}>삭제</button>
          </>
        )}
      />
      <p className="muted small">왼쪽 손잡이를 끌어서 순서를 바꿀 수 있어요. 카테고리는 블록 안에 작은 글자로 표시되고, 블록 색은 과목 색을 따라가요.</p>
    </div>
  );
}
