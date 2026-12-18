import Modal from './Modal.jsx';
import { progressOf, needSlots, setBlockProgress, PERCENTS } from '../lib/progress.js';
import { durationLabel } from '../lib/blocks.js';

// "조금 남음"으로 표시한 블록에 몇 % 했는지 적는 칸
export function PercentPicker({ update, block }) {
  return (
    <div className="pct">
      <p className="pct-q">할 일 전체에서 얼마나 했나요?</p>
      <div className="pct-row">
        {PERCENTS.map((n) => (
          <button
            type="button"
            key={n}
            className={'pct-btn' + (block.progress === n ? ' on' : '')}
            aria-pressed={block.progress === n}
            onClick={() => update((d) => setBlockProgress(d, block.id, n))}
          >
            {n}%
          </button>
        ))}
      </div>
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
      <PercentPicker update={update} block={block} />
      {block.progress ? <ProgressLine data={data} taskId={task.id} /> : null}
    </Modal>
  );
}
