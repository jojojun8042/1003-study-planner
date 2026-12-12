import { useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { PALETTE, uid } from '../lib/data.js';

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

function Subjects({ data, update, toast }) {
  const [name, setName] = useState('');
  const [openColor, setOpenColor] = useState(null);
  const [dragOrder, setDragOrder] = useState(null);
  const rowRefs = useRef({});
  const visible = data.subjects.filter((s) => !s.hidden);
  const hidden = data.subjects.filter((s) => s.hidden);
  const ordered = dragOrder ? dragOrder.map((id) => visible.find((s) => s.id === id)).filter(Boolean) : visible;

  function add() {
    const n = name.trim();
    if (!n) return;
    if (data.subjects.some((s) => s.name === n && !s.hidden)) {
      toast('같은 이름의 과목이 이미 있다.', 'warn');
      return;
    }
    update((d) => {
      d.subjects.push({ id: uid(), name: n, color: PALETTE[d.subjects.length % PALETTE.length], hidden: false });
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
    toast(used ? `'${s.name}' 과목을 숨겼다. 이미 넣은 블록의 색은 그대로 남는다.` : `'${s.name}' 과목을 삭제했다.`);
  }

  // 손잡이를 끌어서 순서 바꾸기
  function startDrag(e, id) {
    e.preventDefault();
    let order = visible.map((s) => s.id);
    setDragOrder(order);
    const move = (ev) => {
      const y = ev.clientY;
      const from = order.indexOf(id);
      let to = from;
      order.forEach((oid, i) => {
        const el = rowRefs.current[oid];
        if (!el || oid === id) return;
        const r = el.getBoundingClientRect();
        const mid = r.top + r.height / 2;
        if (i < from && y < mid) to = Math.min(to, i);
        if (i > from && y > mid) to = Math.max(to, i);
      });
      if (to !== from) {
        order = [...order];
        order.splice(from, 1);
        order.splice(to, 0, id);
        setDragOrder(order);
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const final = order;
      setDragOrder(null);
      update((d) => {
        const vis = final.map((oid) => d.subjects.find((s) => s.id === oid)).filter(Boolean);
        const rest = d.subjects.filter((s) => s.hidden);
        d.subjects = [...vis, ...rest];
      });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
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
      {ordered.length === 0 && <p className="empty">아직 과목이 없다. 과목을 추가하면 블록이 과목 색으로 칠해진다.</p>}
      <div className="mgr-list">
        {ordered.map((s) => (
          <div key={s.id} className="mgr-row" ref={(el) => (rowRefs.current[s.id] = el)}>
            <span className="grip" onPointerDown={(e) => startDrag(e, s.id)} aria-label="순서 바꾸기" title="끌어서 순서 바꾸기">
              <svg width="12" height="16" viewBox="0 0 12 16"><g fill="currentColor"><circle cx="3" cy="3" r="1.4" /><circle cx="9" cy="3" r="1.4" /><circle cx="3" cy="8" r="1.4" /><circle cx="9" cy="8" r="1.4" /><circle cx="3" cy="13" r="1.4" /><circle cx="9" cy="13" r="1.4" /></g></svg>
            </span>
            <button
              className="swatch"
              style={{ background: s.color }}
              onClick={() => setOpenColor(openColor === s.id ? null : s.id)}
              aria-label="색 바꾸기"
            />
            <input className="mgr-name" value={s.name} onChange={(e) => patch(s.id, { name: e.target.value })} />
            <button className="btn small danger-text" onClick={() => remove(s)}>삭제</button>
            {openColor === s.id && (
              <div className="palette">
                {PALETTE.map((c) => (
                  <button
                    key={c}
                    className={'swatch' + (c === s.color ? ' on' : '')}
                    style={{ background: c }}
                    onClick={() => patch(s.id, { color: c })}
                    aria-label={c}
                  />
                ))}
                <label className="custom-color">
                  직접 고르기
                  <input type="color" value={s.color} onChange={(e) => patch(s.id, { color: e.target.value })} />
                </label>
              </div>
            )}
          </div>
        ))}
      </div>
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

  function move(i, dir) {
    update((d) => {
      const j = i + dir;
      if (j < 0 || j >= d.categories.length) return;
      [d.categories[i], d.categories[j]] = [d.categories[j], d.categories[i]];
    });
  }

  function remove(c) {
    update((d) => {
      d.categories = d.categories.filter((x) => x.id !== c.id);
      for (const t of d.tasks) if (t.categoryId === c.id) t.categoryId = '';
    });
    toast(`'${c.name}' 카테고리를 삭제했다.`);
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
      <div className="mgr-list">
        {data.categories.map((c, i) => (
          <div key={c.id} className="mgr-row">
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
            <button className="btn small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="위로">위로</button>
            <button className="btn small" onClick={() => move(i, 1)} disabled={i === data.categories.length - 1} aria-label="아래로">아래로</button>
            <button className="btn small danger-text" onClick={() => remove(c)}>삭제</button>
          </div>
        ))}
      </div>
      <p className="muted small">카테고리는 블록 안에 작은 글자로 표시된다. 블록 색은 과목 색을 따른다.</p>
    </div>
  );
}
