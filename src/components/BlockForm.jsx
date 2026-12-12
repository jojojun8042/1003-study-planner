import { useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import { Field, TimeRange, SubjectSelect, CategorySelect, Check } from './Fields.jsx';
import {
  DAY_NAMES,
  NOTIFY_OPTIONS,
  STATUS,
  uid,
  itemsOnDate,
  weekdayIndex,
  weekStartOf,
  addDays,
  formatDate,
  slotLabel,
  conflictMessage,
} from '../lib/data.js';
import { findConflicts } from '../lib/layout.js';
import { completeAndCompact, deadlineError, blocksAfterDeadline } from '../lib/blocks.js';

// init 형식
// { mode: 'new', date, start, end, kind?, taskId? }
// { mode: 'edit-block', blockId }
// { mode: 'edit-fixed', fixedId, date }
export default function BlockForm({ data, update, init, onClose, toast, onReinsert }) {
  const block = init.mode === 'edit-block' ? data.blocks.find((b) => b.id === init.blockId) : null;
  const fixed = init.mode === 'edit-fixed' ? data.fixedBlocks.find((f) => f.id === init.fixedId) : null;
  const baseTask = block
    ? data.tasks.find((t) => t.id === block.taskId)
    : init.taskId
      ? data.tasks.find((t) => t.id === init.taskId)
      : null;

  const defaultNotify = data.settings.notify.defaultBefore;
  const firstSubject = data.subjects.find((s) => !s.hidden);

  const [kind, setKind] = useState(fixed ? 'fixed' : init.kind || 'task');
  const [taskChoice, setTaskChoice] = useState(baseTask ? baseTask.id : 'new');
  const [f, setF] = useState(() => {
    if (fixed) {
      return {
        title: fixed.title,
        memo: fixed.memo || '',
        days: [...fixed.days],
        start: fixed.start,
        end: fixed.end,
        startDate: fixed.startDate || '',
        endDate: fixed.endDate || '',
        notify: fixed.notifyBefore == null ? '' : String(fixed.notifyBefore),
        date: init.date,
      };
    }
    const date = block ? block.date : init.date;
    return {
      title: baseTask ? baseTask.title : '',
      subjectId: baseTask ? baseTask.subjectId || '' : firstSubject ? firstSubject.id : '',
      categoryId: baseTask ? baseTask.categoryId || '' : data.categories[0] ? data.categories[0].id : '',
      deadline: baseTask ? baseTask.deadline || '' : date,
      memo: baseTask ? baseTask.memo || '' : '',
      aiData: baseTask ? !!baseTask.aiData : !!data.settings.aiDefault,
      date,
      start: block ? block.start : init.start,
      end: block ? block.end : init.end,
      notify: block
        ? block.notifyBefore == null
          ? ''
          : String(block.notifyBefore)
        : defaultNotify == null
          ? ''
          : String(defaultNotify),
      days: [weekdayIndex(date)],
      startDate: '',
      endDate: '',
    };
  });
  const [error, setError] = useState('');
  const [askDelete, setAskDelete] = useState(false);
  const [askReinsert, setAskReinsert] = useState(false);

  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  const isEdit = !!(block || fixed);

  const openTasks = useMemo(
    () => data.tasks.filter((t) => !t.done).sort((a, b) => (a.deadline || '').localeCompare(b.deadline || '')),
    [data.tasks],
  );

  const otherBlocks = baseTask ? data.blocks.filter((b) => b.taskId === baseTask.id && (!block || b.id !== block.id)) : [];

  function chooseTask(id) {
    setTaskChoice(id);
    if (id === 'new') {
      set({ title: '', memo: '' });
      return;
    }
    const t = data.tasks.find((x) => x.id === id);
    if (t) {
      set({
        title: t.title,
        subjectId: t.subjectId || '',
        categoryId: t.categoryId || '',
        deadline: t.deadline || f.date,
        memo: t.memo || '',
        aiData: !!t.aiData,
      });
    }
  }

  function save() {
    const title = f.title.trim();
    if (!title) return setError('이름을 입력해 주세요.');
    if (f.end <= f.start) return setError('끝 시간은 시작 시간보다 늦어야 해요.');
    const notifyBefore = f.notify === '' ? null : Number(f.notify);

    if (kind === 'fixed') {
      if (!f.days.length) return setError('요일을 하나 이상 골라 주세요.');
      if (f.startDate && f.endDate && f.endDate < f.startDate) return setError('적용 기간이 올바르지 않아요.');
      const id = fixed ? fixed.id : uid();
      // 이번 주 기준으로 겹침 확인
      const ws = weekStartOf(f.date);
      const titles = new Set();
      for (const day of f.days) {
        const date = addDays(ws, day);
        findConflicts(itemsOnDate(data, date), f.start, f.end, `f:${id}:${date}`).forEach((t) => titles.add(t));
      }
      update((d) => {
        let fb = d.fixedBlocks.find((x) => x.id === id);
        if (!fb) {
          fb = { id, exceptions: [] };
          d.fixedBlocks.push(fb);
        }
        Object.assign(fb, {
          title,
          days: [...f.days].sort(),
          start: f.start,
          end: f.end,
          startDate: f.startDate || null,
          endDate: f.endDate || null,
          memo: f.memo,
          notifyBefore,
        });
      });
      if (titles.size) toast(conflictMessage([...titles]), 'warn');
      else toast(fixed ? '고정 일정을 수정했어요.' : '고정 일정을 추가했어요.');
      onClose();
      return;
    }

    if (!f.deadline) return setError('마감일을 입력해 주세요.');
    const dErr = deadlineError({ deadline: f.deadline }, f.date);
    if (dErr) return setError(dErr);
    const blockId = block ? block.id : uid();
    const existingTaskId = block ? block.taskId : taskChoice !== 'new' ? taskChoice : null;
    const late = existingTaskId ? blocksAfterDeadline(data, existingTaskId, f.deadline, blockId) : 0;
    if (late) return setError(`같은 할 일의 다른 블록 ${late}개가 마감일 뒤에 있어요. 마감일을 늦추거나 그 블록을 먼저 옮겨 주세요.`);
    const conflicts = findConflicts(itemsOnDate(data, f.date), f.start, f.end, `b:${blockId}`);
    const taskId = block ? block.taskId : taskChoice !== 'new' ? taskChoice : null;
    const newTaskId = taskId || uid();
    update((d) => {
      let task = d.tasks.find((t) => t.id === newTaskId);
      if (!task) {
        task = { id: newTaskId, done: false, createdAt: new Date().toISOString() };
        d.tasks.push(task);
      }
      Object.assign(task, {
        title,
        subjectId: f.subjectId || '',
        categoryId: f.categoryId || '',
        deadline: f.deadline,
        memo: f.memo,
        aiData: f.aiData,
      });
      let b = d.blocks.find((x) => x.id === blockId);
      if (!b) {
        b = { id: blockId, taskId: newTaskId, status: null };
        d.blocks.push(b);
      }
      Object.assign(b, { date: f.date, start: f.start, end: f.end, notifyBefore });
      d.settings.aiDefault = f.aiData;
    });
    if (conflicts.length) toast(conflictMessage(conflicts), 'warn');
    else toast(block ? '블록을 수정했어요.' : '블록을 추가했어요.');
    onClose();
  }

  function setStatus(st) {
    if (!block) return;
    const next = block.status === st ? null : st;
    const prevBlocks = data.blocks;
    const prevTask = data.tasks.find((x) => x.id === block.taskId);
    const prevDone = prevTask ? !!prevTask.done : false;
    let result = { removed: 0, moved: 0 };
    update((d) => {
      const b = d.blocks.find((x) => x.id === block.id);
      if (b) b.status = next;
      const t = d.tasks.find((x) => x.id === block.taskId);
      if (t) {
        if (next === 'done') t.done = true;
        else if (next === 'partial' || next === 'missed') t.done = false;
      }
      if (next === 'done') result = completeAndCompact(d, block.id);
    });
    if (next === 'done') {
      if (result.removed) {
        const msg =
          `뒤쪽에 있던 같은 할 일 블록 ${result.removed}개를 지웠어요.` +
          (result.moved ? ` 그날 일정 ${result.moved}개를 앞으로 당겼어요.` : '');
        toast(msg, 'info', {
          label: '되돌리기',
          onClick: () =>
            update((d) => {
              d.blocks = structuredClone(prevBlocks);
              const t = d.tasks.find((x) => x.id === block.taskId);
              if (t) t.done = prevDone;
            }),
        });
      } else {
        toast('다 한 일로 표시했어요. 할 일 목록에서 빠져요.');
      }
    }
    setAskReinsert(next === 'partial' || next === 'missed');
  }

  function removeBlock(withTask) {
    update((d) => {
      d.blocks = d.blocks.filter((x) => x.id !== block.id);
      if (withTask) {
        d.tasks = d.tasks.filter((x) => x.id !== block.taskId);
        d.blocks = d.blocks.filter((x) => x.taskId !== block.taskId);
      }
    });
    toast(withTask ? '할 일과 블록을 삭제했어요.' : '블록을 삭제했어요.');
    onClose();
  }

  function removeFixed(onlyThisWeek) {
    update((d) => {
      if (onlyThisWeek) {
        const fb = d.fixedBlocks.find((x) => x.id === fixed.id);
        if (fb) fb.exceptions = [...(fb.exceptions || []), init.date];
      } else {
        d.fixedBlocks = d.fixedBlocks.filter((x) => x.id !== fixed.id);
      }
    });
    toast(onlyThisWeek ? `${formatDate(init.date)}에만 고정 일정을 뺐어요.` : '고정 일정을 삭제했어요.');
    onClose();
  }

  const title = fixed ? '고정 일정 수정' : block ? '블록 수정' : '블록 추가';
  const currentStatus = block ? (data.blocks.find((b) => b.id === block.id) || {}).status : null;

  if ((init.mode === 'edit-block' && !block) || (init.mode === 'edit-fixed' && !fixed)) {
    return (
      <Modal title="블록" onClose={onClose}>
        <p className="muted">이 블록은 이미 삭제되었어요.</p>
      </Modal>
    );
  }

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>취소</button>
          <button className="btn primary" onClick={save}>저장</button>
        </>
      }
    >
      {!isEdit && (
        <div className="seg" role="tablist">
          <button className={kind === 'task' ? 'on' : ''} onClick={() => setKind('task')}>할 일</button>
          <button className={kind === 'fixed' ? 'on' : ''} onClick={() => setKind('fixed')}>고정 일정</button>
        </div>
      )}

      {block && (
        <div className="status-box">
          <span className="field-label">진행 상태</span>
          <div className="status-row">
            {Object.entries(STATUS).map(([k, v]) => (
              <button
                key={k}
                className={'status-btn st-' + k + (currentStatus === k ? ' on' : '')}
                onClick={() => setStatus(k)}
              >
                {v.label}
              </button>
            ))}
          </div>
          {askReinsert && (
            <div className="notice">
              다른 시간에 다시 넣을까요?
              <button className="btn small primary" onClick={() => onReinsert(block.taskId)}>다시 넣기</button>
            </div>
          )}
        </div>
      )}

      {kind === 'task' && !isEdit && openTasks.length > 0 && (
        <Field label="할 일 선택" hint="이미 있는 할 일을 고르면 그 할 일을 나눠서 넣을 수 있어요.">
          <select value={taskChoice} onChange={(e) => chooseTask(e.target.value)}>
            <option value="new">새 할 일</option>
            {openTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.deadline ? formatDate(t.deadline) + ' 마감' : '마감일 없음'})
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field label="이름">
        <input
          value={f.title}
          placeholder={kind === 'fixed' ? '예: 학교, 학원' : '예: 수학 숙제'}
          onChange={(e) => set({ title: e.target.value })}
          autoFocus={!isEdit}
        />
      </Field>

      {kind === 'task' ? (
        <>
          <SubjectSelect data={data} update={update} value={f.subjectId} onChange={(v) => set({ subjectId: v })} />
          <CategorySelect data={data} value={f.categoryId} onChange={(v) => set({ categoryId: v })} />
          <div className="row2">
            <Field label="날짜">
              <input type="date" value={f.date} onChange={(e) => e.target.value && set({ date: e.target.value })} />
            </Field>
            <Field label="마감일">
              <input type="date" value={f.deadline} onChange={(e) => set({ deadline: e.target.value })} />
            </Field>
          </div>
        </>
      ) : (
        <Field label="요일" hint="고정 일정은 모든 주에 회색으로 표시돼요.">
          <div className="chips">
            {DAY_NAMES.map((n, i) => (
              <button
                type="button"
                key={n}
                className={'chip' + (f.days.includes(i) ? ' on' : '')}
                onClick={() => set({ days: f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i] })}
              >
                {n}
              </button>
            ))}
          </div>
        </Field>
      )}

      <TimeRange start={f.start} end={f.end} onChange={(start, end) => set({ start, end })} />

      <Field label="알림">
        <select value={f.notify} onChange={(e) => set({ notify: e.target.value })}>
          {NOTIFY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </Field>

      {kind === 'fixed' && (
        <div className="row2">
          <Field label="적용 시작일 (선택)">
            <input type="date" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          </Field>
          <Field label="적용 종료일 (선택)">
            <input type="date" value={f.endDate} onChange={(e) => set({ endDate: e.target.value })} />
          </Field>
        </div>
      )}

      <Field label="메모">
        <textarea rows={2} value={f.memo} onChange={(e) => set({ memo: e.target.value })} />
      </Field>

      {kind === 'task' && (
        <Check checked={f.aiData} onChange={(v) => set({ aiData: v })}>
          AI 데이터에 추가 (이 기록으로 자동 스케줄을 학습해요)
        </Check>
      )}

      {kind === 'task' && baseTask && otherBlocks.length > 0 && (
        <p className="muted small">
          같은 할 일의 다른 블록 {otherBlocks.length}개에도 이름, 과목, 마감일 변경이 함께 적용돼요.
        </p>
      )}

      {error && <p className="error">{error}</p>}

      {block && (
        <div className="danger-zone">
          {!askDelete ? (
            <button className="btn danger-text" onClick={() => setAskDelete(true)}>블록 삭제</button>
          ) : otherBlocks.length ? (
            <button className="btn danger" onClick={() => removeBlock(false)}>이 블록만 삭제</button>
          ) : (
            <div className="row-btns">
              <button className="btn" onClick={() => removeBlock(false)}>블록만 삭제</button>
              <button className="btn danger" onClick={() => removeBlock(true)}>할 일까지 삭제</button>
            </div>
          )}
        </div>
      )}
      {fixed && (
        <div className="danger-zone">
          {!askDelete ? (
            <button className="btn danger-text" onClick={() => setAskDelete(true)}>삭제</button>
          ) : (
            <div className="row-btns">
              <button className="btn" onClick={() => removeFixed(true)}>{formatDate(init.date)}만 빼기</button>
              <button className="btn danger" onClick={() => removeFixed(false)}>모든 주에서 삭제</button>
            </div>
          )}
        </div>
      )}
      {block && (
        <p className="muted small">
          {formatDate(block.date)} {slotLabel(block.start)}~{slotLabel(block.end)}
        </p>
      )}
    </Modal>
  );
}
