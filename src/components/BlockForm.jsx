import { useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import { Field, TimeRange, SubjectSelect, CategorySelect, Check, DurationSelect } from './Fields.jsx';
import { Select, DateField } from './Pickers.jsx';
import { ColorPicker } from './SubjectManager.jsx';
import { TimerCard } from './Timer.jsx';
import { canTimeFixed } from '../lib/timer.js';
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
  diffDays,
  SLOTS,
  subjectColor,
  FIXED_TYPES,
  academySessionNumber,
  nextOccurrence,
} from '../lib/data.js';
import { academyGroup } from '../shared/schedule.js';
import { findConflicts } from '../lib/layout.js';
import {
  deadlineError,
  blocksAfterDeadline,
  duplicateTask,
  splitAroundFixed,
  nearestFreeStart,
  findEarliestFree,
  durationLabel,
} from '../lib/blocks.js';
import { applyStatus, needSlots, progressOf } from '../lib/progress.js';
import { PercentPicker, ProgressLine } from './Percent.jsx';

// init 형식
// { mode: 'new', date, start, end, kind?, taskId? }
// { mode: 'edit-block', blockId }
// { mode: 'edit-fixed', fixedId, date }
// 연결이 끊기면서 혼자 남은 학원 일정의 연결 표시를 지운다
function unlinkLeftover(d, selfId, linkId) {
  const rest = d.fixedBlocks.filter((x) => x.id !== selfId && x.linkId === linkId);
  if (rest.length === 1) delete rest[0].linkId;
}

export default function BlockForm({ data, update, init, onClose, toast, onReinsert, onPlaced, today, nowSlot, timer }) {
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
        ftype: fixed.type || 'etc',
        subjectId: fixed.subjectId || '',
        color: fixed.color || '',
        linkTo: fixed.linkId
          ? (data.fixedBlocks.find((x) => x.id !== fixed.id && x.type === 'academy' && x.linkId === fixed.linkId) || {}).id || ''
          : '',
      };
    }
    const date = block ? block.date : init.date;
    return {
      title: baseTask ? baseTask.title : '',
      subjectId: baseTask ? baseTask.subjectId || '' : firstSubject ? firstSubject.id : '',
      categoryId: baseTask ? baseTask.categoryId || '' : data.categories[0] ? data.categories[0].id : '',
      deadline: baseTask ? baseTask.deadline || '' : addDays(date, 7),
      duration: baseTask ? baseTask.duration || null : null,
      memo: baseTask ? baseTask.memo || '' : '',
      aiData: baseTask ? !!baseTask.aiData : !!data.settings.aiDefault,
      date,
      start: block ? block.start : init.start,
      end: block ? block.end : baseTask ? Math.min(SLOTS, init.start + needSlots(data, baseTask.id, init.end - init.start)) : init.end,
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
  const [colorOpen, setColorOpen] = useState(false);
  const hasSubject = f.ftype === 'academy' || f.ftype === 'study';
  const academySubj = hasSubject && f.subjectId ? data.subjects.find((x) => x.id === f.subjectId) || null : null;
  const [askReinsert, setAskReinsert] = useState(false);
  // 학원 회차: 오늘 이후 첫 수업이 몇 회인지 (직접 바꾸면 sessionEdit에 담긴다)
  const [sessionEdit, setSessionEdit] = useState(null);
  // 같은 학원으로 연결할 수 있는 다른 학원 고정 일정
  const linkOptions = data.fixedBlocks.filter((x) => x.type === 'academy' && (!fixed || x.id !== fixed.id));
  const linkPartner = f.linkTo ? linkOptions.find((x) => x.id === f.linkTo) || null : null;
  const previewLinkId = linkPartner ? linkPartner.linkId || '__new' : '';
  const academyPreview =
    kind === 'fixed' && f.ftype === 'academy' && today
      ? {
          ...(fixed || {}),
          id: fixed ? fixed.id : '__preview',
          start: f.start,
          linkId: previewLinkId || undefined,
          days: f.days,
          startDate: f.startDate || null,
          endDate: f.endDate || null,
          exceptions: fixed ? fixed.exceptions || [] : [],
          since: fixed && fixed.type === 'academy' && fixed.since ? fixed.since : today,
          countFrom: fixed && fixed.type === 'academy' ? fixed.countFrom : undefined,
        }
      : null;
  // 미리보기용 전체 고정 일정: 수정 중인 일정은 미리보기로 바꾸고, 새로 연결할 상대에도 같은 연결 표시를 붙인다
  const previewAll = academyPreview
    ? [
        academyPreview,
        ...data.fixedBlocks
          .filter((x) => !fixed || x.id !== fixed.id)
          .map((x) => (linkPartner && x.id === linkPartner.id && !x.linkId ? { ...x, linkId: '__new' } : x)),
      ]
    : null;
  const academyNextDate = academyPreview && f.days.length ? nextOccurrence(academyPreview, today) : null;
  const academyAutoNo = academyNextDate
    ? Math.max(1, academySessionNumber(academyPreview, academyNextDate, previewAll))
    : 1;
  const academyNo = sessionEdit == null ? academyAutoNo : sessionEdit;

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
        duration: t.duration || null,
        ...(!block ? { end: Math.min(SLOTS, f.start + needSlots(data, id, f.end - f.start)) } : {}),
      });
    }
  }

  const isNewTask = !block && taskChoice === 'new';
  const placingNew = kind === 'task' && !block;

  // 새 블록: 고정 일정과 겹치면 나눠서 넣는다
  const plan = useMemo(() => {
    if (!placingNew || f.end <= f.start) return null;
    const len = f.end - f.start;
    const start = nearestFreeStart(data, f.date, f.start, len);
    return { start, ...splitAroundFixed(data, f.date, start, len) };
  }, [placingNew, data, f.date, f.start, f.end]);

  // 몇 % 했는지 적어 둔 할 일은 남은 시간만큼만 넣는다
  const curTaskId = block ? block.taskId : taskChoice;
  const pct = kind === 'task' ? progressOf(data, curTaskId) : null;
  const placeLen = (duration) => needSlots({ ...data, tasks: [{ id: curTaskId, duration }] }, curTaskId, f.end - f.start);

  // 시작 시간을 바꾸면 끝 시간이 필요한 시간만큼 따라간다
  function changeRange(start, end) {
    if (kind === 'task' && start !== f.start) {
      const len = block && pct != null ? f.end - f.start : placeLen(f.duration);
      set({ start, end: Math.min(SLOTS, start + len) });
      return;
    }
    set({ start, end });
  }

  function changeDuration(v) {
    set({ duration: v, ...(v && !block ? { end: Math.min(SLOTS, f.start + placeLen(v)) } : {}) });
  }

  // 새 할 일이면 날짜를 바꿀 때 마감일도 같은 만큼 움직인다
  function changeDate(date) {
    if (!date) return;
    if (isNewTask && f.deadline) set({ date, deadline: addDays(date, diffDays(f.date, f.deadline)) });
    else set({ date });
  }

  function nearestFree() {
    const len = f.end - f.start;
    const from = today && f.date < today ? today : f.date;
    const r = findEarliestFree(data, from < today ? today : from, f.deadline || addDays(from, 7), len, nowSlot, today, block ? block.id : null);
    if (!r) return setError('마감일 전까지 비어 있는 시간이 없어요.');
    setError('');
    if (isNewTask) set({ date: r.date, start: r.start, end: r.end, deadline: addDays(r.date, diffDays(f.date, f.deadline)) });
    else set({ date: r.date, start: r.start, end: r.end });
  }

  function save() {
    // 학교는 이름을 비워 두면 "학교"로 저장한다
    const title = f.title.trim() || (kind === 'fixed' && f.ftype === 'school' ? '학교' : '');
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
          type: f.ftype || 'etc',
          subjectId: hasSubject ? f.subjectId || '' : '',
          color: f.color || '',
        });
        if (!fb.color) delete fb.color;
        // 학원으로 바꾼 날부터 회차를 센다
        if (fb.type === 'academy' && !fb.since) fb.since = today || f.date;
        // 같은 학원 연결: 연결을 끊으면 혼자 남은 상대의 연결 표시도 지운다
        const oldLink = fb.linkId;
        const partner = fb.type === 'academy' && f.linkTo ? d.fixedBlocks.find((x) => x.id === f.linkTo && x.type === 'academy') : null;
        if (partner) {
          const lid = partner.linkId || uid();
          if (oldLink && oldLink !== lid) unlinkLeftover(d, fb.id, oldLink);
          const newlyLinked = fb.linkId !== lid;
          partner.linkId = lid;
          fb.linkId = lid;
          if (newlyLinked && !fb.memo) fb.memo = partner.memo || '';
        } else if (oldLink) {
          delete fb.linkId;
          unlinkLeftover(d, fb.id, oldLink);
        }
        if (fb.type !== 'academy') {
          delete fb.since;
          delete fb.countFrom;
        } else {
          const members = academyGroup(fb, d.fixedBlocks);
          // 연결된 학원은 메모를 함께 쓴다
          for (const m of members) m.memo = fb.memo;
          if (sessionEdit != null && academyNextDate) {
            // 직접 정한 회차를 기준점으로 저장하고, 그 뒤로는 수업마다 한 회씩 자동으로 올라간다 (연결된 학원도 같이)
            const cf = { date: academyNextDate, n: Math.max(1, Math.floor(sessionEdit) || 1), at: Date.now() };
            for (const m of members) m.countFrom = { ...cf };
          }
        }
      });
      if (titles.size) toast(conflictMessage([...titles]), 'warn');
      else toast(fixed ? '고정 일정을 수정했어요.' : '고정 일정을 추가했어요.');
      onClose();
      return;
    }

    if (!f.deadline) return setError('마감일을 입력해 주세요.');
    const dup = duplicateTask(data, title, block ? block.taskId : taskChoice !== 'new' ? taskChoice : null);
    if (dup) return setError(`아직 끝나지 않은 '${dup.title}' 할 일이 이미 있어요. 위의 "할 일 선택"에서 그 할 일을 골라 이어서 넣거나 이름을 바꿔 주세요.`);
    if (plan && !plan.segments.length) return setError('그날은 고정 일정 때문에 넣을 자리가 없어요.');
    const dErr = deadlineError({ deadline: f.deadline }, f.date);
    if (dErr) return setError(dErr);
    const blockId = block ? block.id : uid();
    const newIds = plan ? plan.segments.map((_, i) => (i === 0 ? blockId : uid())) : [blockId];
    const existingTaskId = block ? block.taskId : taskChoice !== 'new' ? taskChoice : null;
    const late = existingTaskId ? blocksAfterDeadline(data, existingTaskId, f.deadline, blockId) : 0;
    if (late) return setError(`같은 할 일의 다른 블록 ${late}개가 마감일 뒤에 있어요. 마감일을 늦추거나 그 블록을 먼저 옮겨 주세요.`);
    const conflicts = plan
      ? plan.segments.flatMap((seg) => findConflicts(itemsOnDate(data, f.date), seg.start, seg.end, null))
      : findConflicts(itemsOnDate(data, f.date), f.start, f.end, `b:${blockId}`);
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
      task.duration = f.duration;
      if (block) {
        const b = d.blocks.find((x) => x.id === blockId);
        if (b) Object.assign(b, { date: f.date, start: f.start, end: f.end, notifyBefore });
      } else {
        plan.segments.forEach((seg, i) => {
          d.blocks.push({
            id: newIds[i],
            taskId: newTaskId,
            date: f.date,
            start: seg.start,
            end: seg.end,
            status: null,
            notifyBefore,
          });
        });
      }
      d.settings.aiDefault = f.aiData;
    });
    if (!block && plan.segments.length > 1) {
      toast(`고정 일정을 피해서 ${plan.segments.length}개로 나눠 넣었어요.` + (plan.leftover ? ` 하루가 끝나서 ${durationLabel(plan.leftover)}은 못 넣었어요.` : ''));
    } else if (conflicts.length) toast(conflictMessage(conflicts), 'warn');
    else toast(block ? '블록을 수정했어요.' : '블록을 추가했어요.');
    if (!block && onPlaced) onPlaced(f.date, plan.segments[0].start, newIds);
    else onClose();
  }

  function setStatus(st) {
    if (!block) return;
    const next = block.status === st ? null : st;
    const prevBlocks = data.blocks;
    const prevTask = data.tasks.find((x) => x.id === block.taskId);
    const prevDone = prevTask ? !!prevTask.done : false;
    let result = { removed: 0, moved: 0 };
    update((d) => {
      result = applyStatus(d, block.id, next);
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

  const notes = (
    <>
      {placingNew && pct != null && f.end - f.start === placeLen(f.duration) && (
        <p className="plan-preview">{pct}% 한 일이라 남은 {durationLabel(f.end - f.start)}만큼 넣어요.</p>
      )}
      {kind === 'task' && f.duration && !(block && pct != null) && f.end - f.start !== placeLen(f.duration) && (
        <p className="warn-text">
          {pct != null ? '남은' : '필요한'} 시간({durationLabel(placeLen(f.duration))})과 블록 길이({durationLabel(f.end - f.start)})가 달라요. 그래도 저장할 수 있어요.
        </p>
      )}
      {plan && plan.segments.length > 1 && (
        <p className="plan-preview">
          고정 일정과 겹쳐서 나눠 넣어요: {plan.segments.map((x) => `${slotLabel(x.start)}~${slotLabel(x.end)}`).join(', ')}
        </p>
      )}
      {plan && plan.segments.length === 1 && plan.start !== f.start && (
        <p className="plan-preview">고정 일정과 겹쳐서 {slotLabel(plan.segments[0].start)}~{slotLabel(plan.segments[0].end)}에 넣어요.</p>
      )}
      {plan && plan.leftover > 0 && <p className="warn-text">하루가 끝나서 {durationLabel(plan.leftover)}은 들어가지 않아요.</p>}
      {kind === 'task' && today && (f.date < today || (f.date === today && f.start < Math.floor(nowSlot))) && (
        <p className="warn-text">지난 시간이에요. 그래도 넣을 수는 있어요.</p>
      )}
      {error && <p className="error">{error}</p>}
    </>
  );

  return (
    <Modal
      title={title}
      onClose={onClose}
      notes={notes}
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

      {timer && (block || canTimeFixed(fixed) || (fixed && data.timer && data.timer.blockId === fixed.id)) && (
        <TimerCard
          data={data}
          blockId={(block || fixed).id}
          onStart={() => timer.start((block || fixed).id)}
          onPause={timer.pause}
          onResume={timer.resume}
          onStop={timer.stop}
          onExpand={() => timer.expand()}
        />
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
          {currentStatus === 'partial' && (
            <>
              <PercentPicker update={update} block={block} />
              {block.progress ? <ProgressLine data={data} taskId={block.taskId} /> : null}
            </>
          )}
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
          <Select
            title="할 일 선택"
            value={taskChoice}
            onChange={chooseTask}
            options={[
              { value: 'new', label: '새 할 일', color: null },
              ...openTasks.map((t) => ({
                value: t.id,
                label: t.title,
                color: subjectColor(data, t.subjectId),
                sub: t.deadline ? formatDate(t.deadline) + ' 마감' : '마감일 없음',
              })),
            ]}
          />
        </Field>
      )}

      <Field label="이름">
        <input
          value={f.title}
          placeholder={kind === 'fixed' ? (f.ftype === 'school' ? '비워 두면 "학교"로 저장돼요' : '예: 미적 학원') : '예: 수학 숙제'}
          onChange={(e) => set({ title: e.target.value })}
          autoFocus={!isEdit}
        />
      </Field>

      {kind === 'task' ? (
        <>
          <SubjectSelect data={data} update={update} value={f.subjectId} onChange={(v) => set({ subjectId: v })} />
          <CategorySelect data={data} value={f.categoryId} onChange={(v) => set({ categoryId: v })} />
          <DurationSelect value={f.duration} onChange={changeDuration} hint="시작 시간을 고르면 끝 시간이 이 길이에 맞춰져요." />
          <div className="row2">
            <DateField label="날짜" value={f.date} onChange={changeDate} mark={f.deadline} />
            <DateField label="마감일" value={f.deadline} onChange={(v) => set({ deadline: v })} mark={f.date} />
          </div>
        </>
      ) : (
        <>
        <Field label="종류" hint={f.ftype === 'academy' ? '학원 수업이 끝나면 복습, 숙제, 추가 공부 할 일을 추가할지 물어봐요. 회차는 아래에서 직접 정할 수 있어요.' : f.ftype === 'study' ? '할 일처럼 타이머로 공부 시간을 잴 수 있어요. 저장한 뒤 일정을 누르면 공부 시작 버튼이 나와요.' : null}>
          <div className="chips">
            {FIXED_TYPES.map((t) => (
              <button
                type="button"
                key={t.value}
                className={'chip' + ((f.ftype || 'etc') === t.value ? ' on' : '')}
                onClick={() => set({ ftype: t.value })}
              >
                {t.label}
              </button>
            ))}
          </div>
        </Field>
        {hasSubject && (
          <SubjectSelect
            data={data}
            update={update}
            value={f.subjectId}
            onChange={(v) => set({ subjectId: v })}
          />
        )}
        {f.ftype === 'academy' && (
          <Field
            label="같은 학원 연결"
            hint={
              linkOptions.length
                ? '일주일에 여러 번 가는 같은 학원이면 연결해 주세요. 연결하면 메모를 함께 쓰고, 회차도 수업 순서대로 같이 올라가요.'
                : '같은 학원을 다른 요일·시간에도 간다면, 그 일정도 학원으로 만든 뒤 여기서 연결할 수 있어요.'
            }
          >
            {linkOptions.length ? (
              <Select
                title="같은 학원 연결"
                value={f.linkTo || ''}
                onChange={(v) => set({ linkTo: v })}
                options={[
                  { value: '', label: '연결 안 함', color: null },
                  ...linkOptions.map((x) => ({
                    value: x.id,
                    label: `${x.title} · ${x.days.map((dd) => DAY_NAMES[dd]).join('')} ${slotLabel(x.start)}`,
                    color: null,
                  })),
                ]}
              />
            ) : null}
          </Field>
        )}
        {f.ftype === 'academy' && academyNextDate && (
          <Field
            label="회차"
            hint={`${formatDate(academyNextDate)} 수업이 ${academyNo}회예요. 그다음부터는 수업이 끝날 때마다 한 회씩 자동으로 올라가요. 휴강으로 뺀 날은 세지 않아요.`}
          >
            <div className="session-step">
              <button type="button" className="ss-btn" aria-label="회차 줄이기" disabled={academyNo <= 1} onClick={() => setSessionEdit(Math.max(1, academyNo - 1))}>
                −
              </button>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="999"
                className="ss-input"
                aria-label="다음 수업 회차"
                value={academyNo}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  setSessionEdit(Number.isFinite(v) ? Math.min(999, Math.max(1, v)) : 1);
                }}
              />
              <span className="ss-unit">회</span>
              <button type="button" className="ss-btn" aria-label="회차 늘리기" disabled={academyNo >= 999} onClick={() => setSessionEdit(Math.min(999, academyNo + 1))}>
                +
              </button>
              {sessionEdit != null && sessionEdit !== academyAutoNo && (
                <button type="button" className="ss-reset" onClick={() => setSessionEdit(null)}>
                  원래대로
                </button>
              )}
            </div>
          </Field>
        )}
        <Field
          label="색"
          hint={f.color ? null : academySubj ? `${academySubj.name} 과목 색으로 표시되고, 과목 색을 바꾸면 같이 바뀌어요.` : '색을 고르지 않으면 회색으로 표시돼요.'}
        >
          <div className="fixed-color">
            <button type="button" className={'fc-opt' + (!f.color ? ' on' : '')} onClick={() => { set({ color: '' }); setColorOpen(false); }}>
              {academySubj ? (
                <>
                  <span className="fc-sw" style={{ background: academySubj.color }} /> 과목 색 ({academySubj.name})
                </>
              ) : (
                <>
                  <span className="fc-sw gray" /> 기본 회색
                </>
              )}
            </button>
            <button type="button" className={'fc-opt' + (f.color ? ' on' : '')} onClick={() => setColorOpen((o) => !o)}>
              <span className="fc-sw" style={{ background: f.color || 'conic-gradient(#e5484d, #f5a524, #3fc46a, #3b6fd8, #8b5cf6, #e5484d)' }} />
              {f.color ? '색 바꾸기' : '색 고르기'}
            </button>
          </div>
          {colorOpen && <ColorPicker value={f.color} onChange={(c) => set({ color: c })} />}
        </Field>
        <Field label="요일" hint="고정 일정은 모든 주에 같은 시간에 표시돼요.">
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
        </>
      )}

      <TimeRange start={f.start} end={f.end} onChange={changeRange} />
      {kind === 'task' && (
        <div className="row-btns">
          <button type="button" className="btn small" onClick={nearestFree}>가장 가까운 빈 시간</button>
        </div>
      )}

      <Field label="알림">
        <Select title="알림" value={f.notify} onChange={(v) => set({ notify: v })} options={NOTIFY_OPTIONS} />
      </Field>

      {kind === 'fixed' && (
        <div className="row2">
          <DateField label="적용 시작일 (선택)" value={f.startDate} onChange={(v) => set({ startDate: v })} allowEmpty />
          <DateField label="적용 종료일 (선택)" value={f.endDate} onChange={(v) => set({ endDate: v })} allowEmpty />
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
