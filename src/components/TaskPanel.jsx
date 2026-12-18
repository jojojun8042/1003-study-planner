import { useMemo, useState } from 'react';
import { STATUS, diffDays, formatDate, subjectColor } from '../lib/data.js';
import { taskDrag } from '../lib/dnd.js';
import { Select } from './Pickers.jsx';
import { ProgressLine } from './Percent.jsx';

function dday(today, deadline) {
  if (!deadline) return { text: '마감일 없음', cls: '' };
  const n = diffDays(today, deadline);
  if (n < 0) return { text: `기한 ${-n}일 지남`, cls: 'over' };
  if (n === 0) return { text: 'D-day', cls: 'soon' };
  return { text: `D-${n}`, cls: n <= 2 ? 'soon' : '' };
}

export default function TaskPanel({ data, update, today, isMobile, onNewTask, onEditTask, onPlaceTask, onCarryStart, toast }) {
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('');
  const [showDone, setShowDone] = useState(false);

  const list = useMemo(() => {
    const byTask = {};
    for (const b of data.blocks) (byTask[b.taskId] ||= []).push(b);
    return data.tasks
      .filter((t) => (showDone ? t.done : !t.done))
      .filter((t) => !subject || t.subjectId === subject)
      .filter((t) => !category || t.categoryId === category)
      .map((t) => {
        const blocks = (byTask[t.id] || []).slice().sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
        const withStatus = blocks.filter((b) => b.status);
        return { t, blocks, last: withStatus.length ? withStatus[withStatus.length - 1].status : null };
      })
      .sort((a, b) => {
        const ao = a.t.deadline && a.t.deadline < today ? 0 : 1;
        const bo = b.t.deadline && b.t.deadline < today ? 0 : 1;
        if (!showDone && ao !== bo) return ao - bo;
        const ad = a.t.deadline || '9999';
        const bd = b.t.deadline || '9999';
        return showDone ? bd.localeCompare(ad) : ad.localeCompare(bd);
      });
  }, [data, subject, category, showDone, today]);

  const cats = {};
  for (const c of data.categories) cats[c.id] = c.name;

  function toggleDone(t) {
    update((d) => {
      const x = d.tasks.find((y) => y.id === t.id);
      if (x) x.done = !x.done;
    });
    toast(t.done ? '할 일을 다시 목록에 넣었어요.' : '다 한 일로 표시했어요.');
  }

  return (
    <aside className={'panel' + (isMobile ? ' mobile' : '')} data-tour="tasks">
      <div className="panel-head">
        <h2>{showDone ? '다 한 일' : '할 일 목록'}</h2>
        <button className="btn small primary" data-tour="new-task" onClick={onNewTask}>할 일 추가</button>
      </div>
      <div className="panel-filters">
        <Select
          small
          title="과목"
          value={subject}
          onChange={setSubject}
          options={[{ value: '', label: '모든 과목', color: null }, ...data.subjects.filter((s) => !s.hidden).map((s) => ({ value: s.id, label: s.name, color: s.color }))]}
        />
        <Select
          small
          title="카테고리"
          value={category}
          onChange={setCategory}
          options={[{ value: '', label: '모든 카테고리' }, ...data.categories.map((c) => ({ value: c.id, label: c.name }))]}
        />
        <button className={'btn small' + (showDone ? ' on' : '')} onClick={() => setShowDone((v) => !v)}>
          {showDone ? '남은 일 보기' : '다 한 일 보기'}
        </button>
      </div>

      <div className="panel-list">
        {list.length === 0 && (
          <p className="empty">
            {showDone ? '다 한 일이 아직 없어요.' : '해야 할 일이 없어요. 할 일 추가 버튼이나 시간표에서 할 일을 넣을 수 있어요.'}
          </p>
        )}
        {list.map(({ t, blocks, last }, idx) => {
          const dd = dday(today, t.deadline);
          return (
            <div
              key={t.id}
              className={'task' + (dd.cls === 'over' && !t.done ? ' over' : '') + (t.done ? ' done' : '')}
              draggable={!isMobile && !t.done}
              onDragStart={(e) => {
                // 버튼을 눌러 들고 가는 중이면 카드 끌기는 막는다
                if (taskDrag.carrying) {
                  e.preventDefault();
                  return;
                }
                e.dataTransfer.setData('text/task-id', t.id);
                e.dataTransfer.effectAllowed = 'copy';
                taskDrag.taskId = t.id;
              }}
              onDragEnd={() => {
                taskDrag.taskId = null;
              }}
            >
              <button
                className={'task-check' + (t.done ? ' on' : '')}
                onClick={() => toggleDone(t)}
                aria-label={t.done ? '다 한 일 취소' : '다 한 일로 표시'}
              >
                <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              <div className="task-main" onClick={() => onEditTask(t.id)}>
                <div className="task-title">
                  <span className="dot" style={{ background: subjectColor(data, t.subjectId) }} />
                  {t.title}
                </div>
                <div className="task-meta">
                  {cats[t.categoryId] && <span className="tag">{cats[t.categoryId]}</span>}
                  <span className={'dday ' + (t.done ? '' : dd.cls)}>{t.deadline ? formatDate(t.deadline) + ' 마감' : ''} {t.done ? '' : dd.text}</span>
                </div>
                {!t.done && <ProgressLine data={data} taskId={t.id} />}
                <div className="task-sub">
                  {blocks.length ? `${blocks.length}번 배치` : '아직 배치 안 함'}
                  {last ? ` · 마지막: ${STATUS[last].label}` : ''}
                </div>
              </div>
              {!t.done && (
                <button
                  data-tour={idx === 0 ? 'carry' : undefined}
                  className="btn small task-carry"
                  onPointerDown={(e) => onCarryStart(t.id, e)}
                  onClick={(e) => {
                    if (e.detail === 0) onPlaceTask(t.id); // 키보드로 누른 경우
                  }}
                  title="누른 채로 끌면 시간표에 바로 놓을 수 있어요"
                >
                  {blocks.length ? '시간표에 추가하기' : '시간표에 넣기'}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {!isMobile && <p className="panel-tip">할 일을 끌어서 시간표에 놓아도 블록이 생겨요.</p>}
    </aside>
  );
}
