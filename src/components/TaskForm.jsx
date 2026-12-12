import { useState } from 'react';
import Modal from './Modal.jsx';
import { Field, SubjectSelect, CategorySelect, Check } from './Fields.jsx';
import { STATUS, uid, formatDate, slotLabel } from '../lib/data.js';
import { blocksAfterDeadline } from '../lib/blocks.js';

// 할 일 목록에서 쓰는 할 일 추가/수정 창 (시간표 배치 없이)
export default function TaskForm({ data, update, taskId, today, onClose, toast, onPlace }) {
  const task = taskId ? data.tasks.find((t) => t.id === taskId) : null;
  const firstSubject = data.subjects.find((s) => !s.hidden);
  const [f, setF] = useState(() => ({
    title: task ? task.title : '',
    subjectId: task ? task.subjectId || '' : firstSubject ? firstSubject.id : '',
    categoryId: task ? task.categoryId || '' : data.categories[0] ? data.categories[0].id : '',
    deadline: task ? task.deadline || '' : today,
    memo: task ? task.memo || '' : '',
    aiData: task ? !!task.aiData : !!data.settings.aiDefault,
    done: task ? !!task.done : false,
  }));
  const [error, setError] = useState('');
  const [askDelete, setAskDelete] = useState(false);
  const set = (p) => setF((x) => ({ ...x, ...p }));

  const blocks = task
    ? data.blocks
        .filter((b) => b.taskId === task.id)
        .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
    : [];

  function save(thenPlace) {
    const title = f.title.trim();
    if (!title) return setError('이름을 입력해 주세요.');
    if (!f.deadline) return setError('마감일을 입력해 주세요.');
    const late = task ? blocksAfterDeadline(data, task.id, f.deadline) : 0;
    if (late) return setError(`이 할 일의 블록 ${late}개가 새 마감일 뒤에 있어요. 마감일을 늦추거나 그 블록을 먼저 옮겨 주세요.`);
    const id = task ? task.id : uid();
    update((d) => {
      let t = d.tasks.find((x) => x.id === id);
      if (!t) {
        t = { id, createdAt: new Date().toISOString() };
        d.tasks.push(t);
      }
      Object.assign(t, {
        title,
        subjectId: f.subjectId,
        categoryId: f.categoryId,
        deadline: f.deadline,
        memo: f.memo,
        aiData: f.aiData,
        done: f.done,
      });
    });
    toast(task ? '할 일을 수정했어요.' : '할 일을 추가했어요.');
    if (thenPlace) onPlace(id);
    else onClose();
  }

  function remove() {
    update((d) => {
      d.tasks = d.tasks.filter((x) => x.id !== task.id);
      d.blocks = d.blocks.filter((x) => x.taskId !== task.id);
    });
    toast('할 일을 삭제했어요.');
    onClose();
  }

  if (taskId && !task) {
    return (
      <Modal title="할 일" onClose={onClose}>
        <p className="muted">이 할 일은 이미 삭제되었어요.</p>
      </Modal>
    );
  }

  return (
    <Modal
      title={task ? '할 일 수정' : '할 일 추가'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={() => save(true)}>저장하고 시간표에 넣기</button>
          <button className="btn primary" onClick={() => save(false)}>저장</button>
        </>
      }
    >
      <Field label="이름">
        <input value={f.title} placeholder="예: 영어 단어 외우기" onChange={(e) => set({ title: e.target.value })} autoFocus={!task} />
      </Field>
      <SubjectSelect data={data} update={update} value={f.subjectId} onChange={(v) => set({ subjectId: v })} />
      <CategorySelect data={data} value={f.categoryId} onChange={(v) => set({ categoryId: v })} />
      <Field label="마감일">
        <input type="date" value={f.deadline} onChange={(e) => set({ deadline: e.target.value })} />
      </Field>
      <Field label="메모">
        <textarea rows={2} value={f.memo} onChange={(e) => set({ memo: e.target.value })} />
      </Field>
      <Check checked={f.aiData} onChange={(v) => set({ aiData: v })}>AI 데이터에 추가</Check>
      {task && (
        <Check checked={f.done} onChange={(v) => set({ done: v })}>다 한 일로 표시</Check>
      )}

      {blocks.length > 0 && (
        <div className="block-list">
          <span className="field-label">시간표에 넣은 블록</span>
          {blocks.map((b) => (
            <div key={b.id} className="block-list-row">
              <span>{formatDate(b.date)} {slotLabel(b.start)}~{slotLabel(b.end)}</span>
              <span className={'tag st-' + (b.status || 'none')}>{b.status ? STATUS[b.status].label : '표시 안 함'}</span>
            </div>
          ))}
        </div>
      )}

      {error && <p className="error">{error}</p>}

      {task && (
        <div className="danger-zone">
          {!askDelete ? (
            <button className="btn danger-text" onClick={() => setAskDelete(true)}>할 일 삭제</button>
          ) : (
            <div className="row-btns">
              <span className="muted small">시간표의 블록 {blocks.length}개도 함께 삭제돼요.</span>
              <button className="btn danger" onClick={remove}>삭제</button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
