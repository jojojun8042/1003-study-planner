import { useBackClose } from '../lib/back.js';
import { useSheetDrag } from '../lib/sheetDrag.js';
import { useEffect } from 'react';

// 폰에서는 아래에서 올라오는 창(바텀 시트)으로 보인다.
// 윗부분(손잡이, 제목 줄)을 아래로 끌어내리면 닫히고, 조금만 내리면 다시 올라간다.
export default function Modal({ title, onClose, children, footer, wide, notes }) {
  useBackClose(true, onClose);
  const { dy, closing, grab, style } = useSheetDrag(onClose);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.querySelector('.psheet-back')) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className={'modal-back' + (closing ? ' closing' : '')}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      style={dy ? { background: `rgba(17, 22, 33, ${Math.max(0, 0.42 - dy / 900)})` } : undefined}
    >
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} style={style}>
        <div className="modal-grab" {...grab}>
          <div className="sheet-handle" aria-hidden="true" />
          <div className="modal-head">
            <h2>{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="닫기">
              <svg width="18" height="18" viewBox="0 0 18 18"><path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </button>
          </div>
        </div>
        <div className="modal-body">{children}</div>
        {notes && <div className="modal-notes">{notes}</div>}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
