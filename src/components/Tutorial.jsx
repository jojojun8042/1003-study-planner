import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isIOS, isStandalone, enableNotifications, permission, notificationSupported } from '../lib/push.js';

// 직접 해 보면서 배우는 튜토리얼
// action 단계는 사용자가 실제로 해내면(check 가 true) 자동으로 다음 단계로 넘어간다.
function buildSteps(isMobile) {
  const iosBrowser = isIOS() && !isStandalone();
  return [
    {
      id: 'intro',
      title: '공부 플래너에 오신 걸 환영해요',
      text: '직접 해 보면서 사용법을 익혀 볼게요. 과목과 고정 일정을 넣고, 할 일을 만들어 시간표에 배치하는 것까지 차례대로 안내해 드려요.',
    },
    {
      id: 'subject',
      kind: 'action',
      target: 'subjects',
      title: '1. 과목 추가하기',
      text: '과목 버튼을 눌러 과목을 하나 추가해 보세요. 예를 들어 "수학"이요. 색 동그라미를 누르면 무지개 색과 진하기를 고를 수 있어요.',
      check: (d, s) => d.subjects.filter((x) => !x.hidden).length > s.subjects,
    },
    {
      id: 'fixed',
      kind: 'action',
      target: 'add',
      title: '2. 고정 일정 넣기',
      text: (isMobile ? '+ 버튼' : '블록 추가 버튼') + '을 누르고 "고정 일정" 탭에서 학교나 학원처럼 매주 반복되는 일정을 넣어 보세요. 종류를 학원으로 고르면 수업이 끝날 때 "미적 1회-복습"처럼 회차가 붙은 할 일을 추가할지 물어봐요.',
      check: (d, s) => d.fixedBlocks.length > s.fixed,
    },
    {
      id: 'lock',
      kind: 'action',
      target: 'timetable',
      title: '3. 고정 일정 잠금 풀기',
      text: '고정 일정은 실수로 움직이지 않게 잠겨 있어요. 회색 블록 오른쪽 위 자물쇠를 눌러 잠금을 풀어 보세요. 풀면 옮기거나 길이를 바꿀 수 있고, 다시 누르면 잠겨요.',
      check: (d, s) => d.fixedBlocks.some((f) => (f.locked !== false) !== (s.locks[f.id] ?? true)),
    },
    {
      id: 'task',
      kind: 'action',
      target: 'new-task',
      title: '4. 할 일 만들기',
      text: '"할 일 추가"를 눌러 할 일을 만들어 보세요. 필요한 시간을 고르고 "시간표에 추가하기"가 켜져 있으면 만들자마자 시간표에 들어가요. 마감일은 일주일 뒤로 자동으로 정해져요.',
      check: (d, s) => d.tasks.length > s.tasks,
    },
    {
      id: 'carry',
      kind: 'action',
      target: 'carry',
      title: '5. 목록에서 끌어 넣기',
      text: '할 일 목록의 "시간표에 추가하기" 버튼을 누른 채로 시간표까지 끌고 가서 놓아 보세요. 필요한 시간만큼 블록이 들어가요. 고정 일정 위에 놓으면 나란히 보이고, 뒤 일정과 겹치면 뒤 일정이 밀려요.',
      check: (d, s) => d.blocks.length > s.blocks,
    },
    {
      id: 'move',
      kind: 'action',
      target: 'timetable',
      title: '6. 블록 옮기기',
      text: isMobile
        ? '블록을 길게 누른 뒤 끌어서 옮겨 보세요. 위쪽이나 아래쪽 끝을 길게 눌러 끌면 길이가 바뀌어요. 옮긴 뒤에는 아래 알림에서 되돌릴 수 있어요.'
        : '블록 가운데를 끌어서 옮겨 보세요. 위쪽이나 아래쪽 끝을 끌면 길이가 바뀌어요. 옮긴 뒤에는 아래 알림에서 되돌릴 수 있어요.',
      check: (d, s) => d.blocks.some((b) => s.pos[b.id] && s.pos[b.id] !== `${b.date}|${b.start}|${b.end}`),
    },
    {
      id: 'status',
      kind: 'action',
      target: 'timetable',
      title: '7. 진행 상태 표시하기',
      text: '블록을 눌러 "다 했음", "조금 남음", "못 했음" 중 하나를 골라 보세요. 블록 왼쪽에 초록, 노랑, 빨강으로 표시돼요. 못 한 일은 다음 날 처음 열 때 오늘 빈 시간에 넣을지 물어봐요.',
      check: (d, s) => d.blocks.some((b) => (b.status || null) !== (s.status[b.id] ?? null) && b.id in s.status),
    },
    isMobile
      ? {
          id: 'swipe',
          target: 'timetable',
          title: '8. 날짜 넘기기와 창 닫기',
          text: '시간표를 왼쪽으로 밀면 다음 날, 오른쪽으로 밀면 전날로 넘어가요. 아래에서 올라온 창은 윗부분을 아래로 끌어내리면 닫혀요.',
        }
      : {
          id: 'week',
          target: 'week',
          title: '8. 주 넘기기',
          text: '위쪽 화살표로 주를 넘길 수 있어요. 고정 일정은 모든 주에 그대로 있고, 할 일 블록은 넣은 날짜에만 보여요.',
        },
    {
      id: 'now',
      target: 'now-card',
      title: '9. 지금 할 일',
      text: '시간표 위 카드에 지금 해야 할 일과 다음 일정이 보여요. 블록을 열지 않고 여기서 바로 진행 상태를 표시할 수 있어요.',
    },
    {
      id: 'stats',
      target: 'stats',
      title: '10. 주간 통계',
      text: '통계 버튼을 누르면 이번 주에 계획한 시간과 실제로 한 시간, 과목별과 요일별 공부 시간, 지난주와의 비교를 볼 수 있어요.',
    },
    {
      id: 'notify',
      kind: 'notify',
      target: 'settings',
      title: '11. 알림 켜기',
      text: iosBrowser
        ? '아이폰은 Safari 아래쪽 공유 버튼에서 "홈 화면에 추가"를 누른 뒤, 홈 화면의 아이콘으로 접속해야 알림을 켤 수 있어요. 나중에 설정에서 켜 주세요.'
        : '알림을 켜 두면 블록 시작 전, 마감 전날, 아침에 알려 드려요. 아래 버튼을 눌러 알림을 허용해 주세요.',
      canEnable: !iosBrowser,
    },
    {
      id: 'done',
      title: '준비가 끝났어요',
      text: '진행 상태 기록이 쌓이면 AI 스케줄이 남은 할 일을 잘 해내는 시간에 자동으로 넣어 줘요. 튜토리얼은 설정에서 다시 볼 수 있어요.',
    },
  ];
}

function makeSnapshot(data) {
  const pos = {};
  const status = {};
  for (const b of data.blocks) {
    pos[b.id] = `${b.date}|${b.start}|${b.end}`;
    status[b.id] = b.status || null;
  }
  const locks = {};
  for (const f of data.fixedBlocks) locks[f.id] = f.locked !== false;
  return {
    subjects: data.subjects.filter((x) => !x.hidden).length,
    fixed: data.fixedBlocks.length,
    tasks: data.tasks.length,
    blocks: data.blocks.length,
    pos,
    status,
    locks,
  };
}

export default function Tutorial({ data, isMobile, modalOpen, userId, onDone, onStep, hidden }) {
  const steps = useMemo(() => buildSteps(isMobile), [isMobile]);
  const [i, setI] = useState(0);
  const [snap, setSnap] = useState(() => makeSnapshot(data));
  const [success, setSuccess] = useState(false);
  const [rect, setRect] = useState(null);
  const [notifyMsg, setNotifyMsg] = useState('');
  const step = steps[i];
  const last = i === steps.length - 1;
  const dataRef = useRef(data);
  dataRef.current = data;

  function go(n) {
    setSuccess(false);
    setNotifyMsg('');
    setSnap(makeSnapshot(dataRef.current));
    setI(n);
  }

  useEffect(() => {
    if (onStep) onStep(step.target);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  // 사용자가 해냈는지 확인
  useEffect(() => {
    if (step.kind !== 'action' || success) return;
    if (step.check(data, snap)) setSuccess(true);
  }, [data, snap, step, success]);

  // 해냈으면 잠깐 "잘했어요!"를 보여 주고 다음 단계로
  useEffect(() => {
    if (!success) return;
    const t = setTimeout(() => go(i + 1), 1100);
    return () => clearTimeout(t);
  }, [success, i]); // eslint-disable-line react-hooks/exhaustive-deps

  // 강조할 위치 계산 (화면이 바뀌어도 따라가도록 주기적으로)
  useLayoutEffect(() => {
    const measure = () => {
      if (!step.target || modalOpen) return setRect(null);
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      if (!el) return setRect(null);
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return setRect(null);
      const pad = 6;
      const top = Math.max(4, r.top - pad);
      const left = Math.max(4, r.left - pad);
      const bottom = Math.min(window.innerHeight - 4, r.bottom + pad);
      const right = Math.min(window.innerWidth - 4, r.right + pad);
      setRect((old) =>
        old && old.top === top && old.left === left && old.width === right - left && old.height === bottom - top
          ? old
          : { top, left, width: right - left, height: bottom - top },
      );
    };
    measure();
    const t = setInterval(measure, 400);
    window.addEventListener('resize', measure);
    return () => {
      clearInterval(t);
      window.removeEventListener('resize', measure);
    };
  }, [i, step.target, modalOpen]);

  async function turnOn() {
    const r = await enableNotifications(userId);
    setNotifyMsg(r.message);
    if (r.ok) setSuccess(true);
  }

  // 할 일을 들고 끄는 동안에는 가리지 않게 숨긴다
  if (hidden) return null;

  // 입력창이 열려 있을 때는 화면을 가리지 않게 작은 안내만 띄운다
  if (modalOpen) {
    return (
      <div className={'tour-dock' + (isMobile ? ' mobile' : '') + (success ? ' ok' : '')} role="status">
        <span className="tour-dock-step">{success ? `${step.title} · 잘했어요!` : step.title}</span>
        {!isMobile && !success && <span className="tour-dock-text">{step.text}</span>}
      </div>
    );
  }

  const isAction = step.kind === 'action';
  const blocking = !isAction && step.kind !== 'notify';

  let cardStyle = {};
  if (rect) {
    const vh = window.innerHeight;
    const cardH = 230;
    const big = rect.height > vh * 0.5;
    if (big) cardStyle = isMobile ? { bottom: 80 } : { bottom: 24, right: 24, left: 'auto', marginLeft: 0 };
    else if (rect.top + rect.height + cardH + 12 < vh) cardStyle = { top: rect.top + rect.height + 12 };
    else cardStyle = { top: Math.max(12, rect.top - cardH - 12) };
  }

  return (
    <div className={'tour' + (blocking ? '' : ' passthrough')}>
      {rect ? <div className="tour-hole" style={rect} /> : blocking ? <div className="tour-dim" /> : null}
      <div className={'tour-card' + (rect ? '' : ' center') + (success ? ' ok' : '')} style={cardStyle} role="dialog" aria-label="튜토리얼">
        <div className="tour-count">{i + 1} / {steps.length}</div>
        <h3>{success ? '잘했어요!' : step.title}</h3>
        <p>{step.text}</p>
        {step.kind === 'notify' && step.canEnable && notificationSupported() && permission() !== 'granted' && (
          <button className="btn primary wide-btn" onClick={turnOn}>알림 켜기</button>
        )}
        {step.kind === 'notify' && permission() === 'granted' && <p className="tour-note">이미 알림이 켜져 있어요.</p>}
        {notifyMsg && <p className="tour-note">{notifyMsg}</p>}
        {isAction && !success && <p className="tour-note">직접 해 보면 자동으로 다음 단계로 넘어가요.</p>}
        <div className="tour-btns">
          {!last && <button className="btn ghost" onClick={onDone}>튜토리얼 끝내기</button>}
          <span className="spacer" />
          {i > 0 && !success && <button className="btn" onClick={() => go(i - 1)}>이전</button>}
          {!success && (
            <button className={'btn' + (isAction ? '' : ' primary')} onClick={() => (last ? onDone() : go(i + 1))}>
              {last ? '시작하기' : isAction ? '건너뛰기' : i === 0 ? '시작하기' : '다음'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
