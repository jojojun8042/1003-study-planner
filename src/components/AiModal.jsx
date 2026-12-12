import { useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import { collectRecords, readiness, analyze, summary, suggest, READY_COUNT } from '../lib/ai.js';
import { uid, formatDate, slotLabel, subjectColor } from '../lib/data.js';

export default function AiModal({ data, update, today, nowSlot, onClose, toast }) {
  const records = useMemo(() => collectRecords(data), [data]);
  const ready = readiness(records);
  const profiles = useMemo(() => analyze(records), [records]);
  const best = useMemo(() => summary(data, profiles), [data, profiles]);
  const [proposals, setProposals] = useState(null);
  const [picked, setPicked] = useState({});

  const tasks = {};
  for (const t of data.tasks) tasks[t.id] = t;

  function run() {
    const p = suggest(data, today, nowSlot);
    setProposals(p);
    const sel = {};
    p.forEach((x, i) => {
      if (x.date) sel[i] = true;
    });
    setPicked(sel);
  }

  function apply() {
    const chosen = proposals.filter((x, i) => x.date && picked[i]);
    if (!chosen.length) return;
    const before = data.settings.notify.defaultBefore;
    update((d) => {
      for (const x of chosen) {
        d.blocks.push({
          id: uid(),
          taskId: x.taskId,
          date: x.date,
          start: x.start,
          end: x.end,
          status: null,
          notifyBefore: before == null ? null : before,
        });
      }
    });
    toast(`AI가 짠 블록 ${chosen.length}개를 시간표에 넣었어요.`);
    onClose();
  }

  const pct = Math.min(100, Math.round((ready.n / READY_COUNT) * 100));

  return (
    <Modal
      title="AI 자동 스케줄"
      onClose={onClose}
      wide
      footer={
        proposals && proposals.some((x) => x.date) ? (
          <>
            <button className="btn" onClick={() => setProposals(null)}>다시 보기</button>
            <button className="btn primary" onClick={apply}>선택한 블록 넣기</button>
          </>
        ) : null
      }
    >
      {!proposals && (
        <>
          <div className="ai-progress">
            <div className="ai-bar"><span style={{ width: pct + '%' }} /></div>
            <span>데이터 {ready.n}/{READY_COUNT}개</span>
          </div>
          <p className="muted">
            "AI 데이터에 추가"를 체크한 블록 중에서 진행 상태(다 했음, 조금 남음, 못 했음)를 표시한 블록이 데이터로 쌓여요.
            블록이 {READY_COUNT}개 모이거나, 4주 이상 기록이 20개 넘게 쌓이면 자동 스케줄을 쓸 수 있어요.
          </p>
          {best.length > 0 && (
            <div className="ai-summary">
              <span className="field-label">지금까지 분석한 결과</span>
              {best.map((b) => (
                <div key={b.subject.id} className="ai-row">
                  <span className="dot" style={{ background: b.subject.color }} />
                  <b>{b.subject.name}</b>
                  <span>잘 해내는 시간 {b.time}</span>
                  <span className="muted">보통 {b.minutes}분</span>
                </div>
              ))}
            </div>
          )}
          <button className="btn primary wide-btn" disabled={!ready.ready} onClick={run}>
            {ready.ready ? '남은 할 일로 스케줄 짜기' : '데이터가 더 모여야 해요'}
          </button>
        </>
      )}

      {proposals && (
        <>
          {proposals.length === 0 ? (
            <p className="empty">새로 넣을 할 일이 없어요. 마감 전이고 아직 앞으로의 시간표에 넣지 않은 할 일만 넣어요.</p>
          ) : (
            <div className="ai-list">
              <p className="muted small">미리보기예요. 체크한 것만 시간표에 들어가요.</p>
              {proposals.map((x, i) => {
                const t = tasks[x.taskId];
                if (!t) return null;
                return (
                  <label key={i} className={'ai-item' + (x.date ? '' : ' none')}>
                    <input
                      type="checkbox"
                      disabled={!x.date}
                      checked={!!picked[i]}
                      onChange={(e) => setPicked((p) => ({ ...p, [i]: e.target.checked }))}
                    />
                    <span className="dot" style={{ background: subjectColor(data, t.subjectId) }} />
                    <span className="ai-title">{t.title}</span>
                    <span className="muted">
                      {x.date
                        ? `${formatDate(x.date)} ${slotLabel(x.start)}~${slotLabel(x.end)}`
                        : '마감 전까지 빈 시간이 없어요'}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
