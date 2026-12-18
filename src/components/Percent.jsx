import Modal from './Modal.jsx';
import { progressOf, needSlots, setBlockProgress } from '../lib/progress.js';
import { durationLabel } from '../lib/blocks.js';

// "조금 남음"으로 표시한 블록에 몇 % 했는지 적는 바. 동그라미를 좌우로 움직여 10%씩 고른다
// 0%는 아직 안 고른 것이고, 100%는 "다 했음"이라서 90%까지만 고를 수 있다
export function PercentPicker({ data, update, block }) {
  const pct = block.progress || 0;
  return (
    <div className="pct">
      <p className="pct-q">할 일 전체에서 얼마나 했나요? <b>{pct}%</b></p>
      <input
        type="range"
        className="pct-range"
        min="0"
        max="100"
        step="10"
        value={pct}
        style={{ '--p': pct / 100 }}
        aria-label="얼마나 했는지"
        aria-valuetext={`${pct}%`}
        onChange={(e) => {
          const n = Math.min(90, Number(e.target.value));
          if (n !== pct) update((d) => setBlockProgress(d, block.id, n));
        }}
      />
      <p className="pct-now">{pct ? `${durationLabel(needSlots(data, block.taskId))} 남았어요.` : '동그라미를 움직여서 골라 주세요.'}</p>
    </div>
  );
}

// 할 일 하나의 진행률 막대와 남은 시간
export function ProgressLine({ data, taskId }) {
  const pct = progressOf(data, taskId);
  if (pct == null) return null;
  return (
    <div className="pct-line">
      <span className="pct-bar" aria-hidden="true"><i style={{ width: pct + '%' }} /></span>
      <span>{pct}% 했어요. {durationLabel(needSlots(data, taskId))} 남았어요.</span>
    </div>
  );
}

// 지금 할 일 카드나 타이머에서 "조금 남음"을 눌렀을 때 뜨는 창
export function PercentSheet({ data, update, blockId, onPlace, onClose }) {
  const block = data.blocks.find((b) => b.id === blockId);
  const task = block && data.tasks.find((t) => t.id === block.taskId);
  if (!task) return null;
  return (
    <Modal
      title="조금 남았어요"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>닫기</button>
          {block.progress ? (
            <button className="btn primary" onClick={() => onPlace(task.id)}>
              남은 {durationLabel(needSlots(data, task.id))} 시간표에 넣기
            </button>
          ) : null}
        </>
      }
    >
      <p className="muted">{task.title}</p>
      <PercentPicker data={data} update={update} block={block} />
    </Modal>
  );
}
