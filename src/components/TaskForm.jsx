import { useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import { Field, SubjectSelect, CategorySelect, Check, DurationSelect, StartSelect } from './Fields.jsx';
import { DateField } from './Pickers.jsx';
import { STATUS, SLOTS, uid, formatDate, slotLabel, addDays, diffDays } from '../lib/data.js';
import {
  blocksAfterDeadline,
  duplicateTask,
  splitAroundFixed,
  nearestFreeStart,
  findEarliestFree,
  durationLabel,
  deadlineError,
} from '../lib/blocks.js';
import { needSlots, progressOf } from '../lib/progress.js';

const DEFAULT_DURATION = 2; // 1시간

// 할 일 목록에서 쓰는 할 일 추가/수정 창
// 새로 만들 때는 "시간표에 추가하기"가 기본으로 켜져 있어서 블록까지 한 번에 만든다
export default function TaskForm({ data, update, taskId, today, nowSlot, onClose, toast, onPlace, onPlaced }) {
  const task = taskId ? data.tasks.find((t) => t.id === taskId) : null;
  const firstSubject = data.subjects.find((s) => !s.hidden);

  const [f, setF] = useState(() => {
    const duration = task ? task.duration || null : DEFAULT_DURATION;
    const free = findEarliestFree(data, today, addDays(today, 6), duration || DEFAULT_DURATION, nowSlot, today);
    const date = free ? free.date : today;
    return {
      title: task ? task.title : '',
      subjectId: task ? task.subjectId || '' : firstSubject ? firstSubject.id : '',
      categoryId: task ? task.categoryId || '' : data.categories[0] ? data.categories[0].id : '',
      duration,
      deadline: task ? task.deadline || '' : addDays(date, 7),
      memo: task ? task.memo || '' : '',
      aiData: task ? !!task.aiData : !!data.settings.aiDefault,
      done: task ? !!task.done : false,
      place: !task,
      date,
      start: free ? free.start : Math.min(SLOTS - 1, Math.max(0, Math.ceil(nowSlot))),
    };
  });
  const [error, setError] = useState('');
  const [askDelete, setAskDelete] = useState(false);
  const set = (p) => setF((x) => ({ ...x, ...p }));

  const pct = task ? progressOf(data, task.id) : null;
  const blocks = task
    ? data.blocks.filter((b) => b.taskId === task.id).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
    : [];

  // 시간표에 넣을 때의 미리보기 (고정 일정과 겹치면 나눠서 넣는다)
  const len = f.duration || DEFAULT_DURATION;
  const plan = useMemo(() => {
    if (!f.place) return null;
    const start = nearestFreeStart(data, f.date, f.start, len);
    return { start, ...splitAroundFixed(data, f.date, start, len) };
  }, [data, f.place, f.date, f.start, len]);

  // 시작 날짜를 바꾸면 마감일도 같은 만큼 움직인다
  function changeDate(date) {
    if (!date) return;
    const gap = f.deadline ? diffDays(f.date, f.deadline) : 7;
    set({ date, deadline: addDays(date, gap) });
  }

  function nearestFree() {
    const r = findEarliestFree(data, today, f.deadline || addDays(today, 7), len, nowSlot, today);
    if (!r) return setError('마감일 전까지 비어 있는 시간이 없어요.');
    setError('');
    set({ date: r.date, start: r.start });
  }

  function save(thenPlace) {
    const title = f.title.trim();
    if (!title) return setError('이름을 입력해 주세요.');
    if (!f.deadline) return setError('마감일을 입력해 주세요.');
    const dup = duplicateTask(data, title, task ? task.id : null);
    if (dup) return setError(`아직 끝나지 않은 '${dup.title}' 할 일이 이미 있어요. 다른 이름을 쓰거나 그 할 일을 이어서 넣어 주세요.`);
    const late = task ? blocksAfterDeadline(data, task.id, f.deadline) : 0;
    if (late) return setError(`이 할 일의 블록 ${late}개가 새 마감일 뒤에 있어요. 마감일을 늦추거나 그 블록을 먼저 옮겨 주세요.`);
    if (f.place) {
      const dErr = deadlineError({ deadline: f.deadline }, f.date);
      if (dErr) return setError(dErr);
      if (!plan.segments.length) return setError('그날은 고정 일정 때문에 넣을 자리가 없어요.');
    }

    const id = task ? task.id : uid();
    const newIds = f.place ? plan.segments.map(() => uid()) : [];
    const before = data.settings.notify.defaultBefore;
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
        duration: f.duration,
        deadline: f.deadline,
        memo: f.memo,
        aiData: f.aiData,
        done: f.done,
      });
      if (f.place) {
        plan.segments.forEach((seg, i) => {
          d.blocks.push({
            id: newIds[i],
            taskId: id,
            date: f.date,
            start: seg.start,
            end: seg.end,
            status: null,
            notifyBefore: before == null ? null : before,
          });
        });
      }
      d.settings.aiDefault = f.aiData;
    });

    if (f.place) {
      let msg = `할 일을 만들고 ${formatDate(f.date)} ${slotLabel(plan.segments[0].start)}에 넣었어요.`;
      if (plan.segments.length > 1) msg = `고정 일정을 피해서 ${plan.segments.length}개로 나눠 넣었어요.`;
      if (plan.leftover) msg += ` 하루가 끝나서 ${durationLabel(plan.leftover)}은 못 넣었어요.`;
      toast(msg, plan.leftover ? 'warn' : 'info');
      onPlaced(f.date, plan.segments[0].start, newIds);
      return;
    }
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

  const isPast = f.place && plan && (f.date < today || (f.date === today && plan.start < Math.floor(nowSlot)));

  const notes = (
    <>
      {f.place && plan && plan.segments.length > 0 && (
        <p className="plan-preview">
          {formatDate(f.date)} {plan.segments.map((s) => `${slotLabel(s.start)}~${slotLabel(s.end)}`).join(', ')}에 넣어요.
          {plan.segments.length > 1 && ' 고정 일정을 피해 나눠서 넣어요.'}
          {plan.start !== f.start && plan.segments.length === 1 && ' 고정 일정과 겹쳐서 가장 가까운 빈 시간으로 옮겼어요.'}
        </p>
      )}
      {f.place && plan && plan.leftover > 0 && <p className="warn-text">하루가 끝나서 {durationLabel(plan.leftover)}은 들어가지 않아요.</p>}
      {isPast && <p className="warn-text">지난 시간이에요. 그래도 넣을 수는 있어요.</p>}
      {error && <p className="error">{error}</p>}
    </>
  );

  return (
    <Modal
      title={task ? '할 일 수정' : '할 일 추가'}
      onClose={onClose}
      notes={notes}
      footer={
        <>
          {task && !task.done && (
            <button className="btn" onClick={() => save(true)}>저장하고 시간표에 추가하기</button>
          )}
          <button className="btn primary" onClick={() => save(false)}>{f.place ? '만들고 시간표에 넣기' : '저장'}</button>
        </>
      }
    >
      <Field label="이름">
        <input value={f.title} placeholder="예: 영어 단어 외우기" onChange={(e) => set({ title: e.target.value })} autoFocus={!task} />
      </Field>
      <SubjectSelect data={data} update={update} value={f.subjectId} onChange={(v) => set({ subjectId: v })} />
      <CategorySelect data={data} value={f.categoryId} onChange={(v) => set({ categoryId: v })} />
      <DurationSelect
        value={f.duration}
        onChange={(v) => set({ duration: v })}
        hint={pct ? `${pct}% 했어요. 시간표에는 남은 ${durationLabel(needSlots({ ...data, tasks: [{ id: task.id, duration: f.duration }] }, task.id))}만큼 넣어요.` : '시간표에 넣을 때 이 길이로 블록이 만들어져요.'}
      />

      {!task && (
        <div className="place-box">
          <Check checked={f.place} onChange={(v) => set({ place: v })}>시간표에 추가하기</Check>
          {f.place && (
            <>
              <div className="row2">
                <DateField label="날짜" value={f.date} onChange={changeDate} mark={f.deadline} />
                <StartSelect value={f.start} onChange={(v) => set({ start: v })} />
              </div>
              <button type="button" className="btn small" onClick={nearestFree}>가장 가까운 빈 시간</button>
            </>
          )}
        </div>
      )}

      <DateField
        label="마감일"
        value={f.deadline}
        onChange={(v) => set({ deadline: v })}
        mark={f.place ? f.date : null}
        hint={!task && f.place ? '기본은 시작 날짜부터 일주일이에요. 날짜를 바꾸면 마감일도 같이 움직여요.' : null}
      />
      <Field label="메모">
        <textarea rows={2} value={f.memo} onChange={(e) => set({ memo: e.target.value })} />
      </Field>
      <Check checked={f.aiData} onChange={(v) => set({ aiData: v })}>AI 데이터에 추가</Check>
      {task && <Check checked={f.done} onChange={(v) => set({ done: v })}>다 한 일로 표시</Check>}

      {blocks.length > 0 && (
        <div className="block-list">
          <span className="field-label">시간표에 넣은 블록</span>
          {blocks.map((b) => (
            <div key={b.id} className="block-list-row">
              <span>{formatDate(b.date)} {slotLabel(b.start)}~{slotLabel(b.end)}</span>
              <span className={'tag st-' + (b.status || 'none')}>{b.status ? STATUS[b.status].label + (b.progress ? ` ${b.progress}%` : '') : '표시 안 함'}</span>
            </div>
          ))}
        </div>
      )}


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
