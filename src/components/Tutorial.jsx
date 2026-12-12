import { useEffect, useLayoutEffect, useState } from 'react';
import { isIOS, isStandalone } from '../lib/push.js';

function buildSteps(isMobile) {
  const ios = isIOS() && !isStandalone();
  return [
    {
      title: '공부 플래너에 온 것을 환영한다',
      text: '주요 기능을 차례대로 소개한다. 언제든 건너뛸 수 있고, 설정에서 다시 볼 수 있다.',
    },
    {
      target: 'timetable',
      title: '시간표',
      text: '하루는 오전 5시에 시작해서 30분 단위 48칸으로 나뉜다. 새벽 0시부터 5시까지는 전날 칸의 아래쪽에 표시된다.',
    },
    {
      target: 'subjects',
      title: '과목 정하기',
      text: '먼저 과목을 추가한다. 과목마다 색과 순서를 정할 수 있고, 할 일 블록은 과목 색으로 칠해진다. 카테고리(숙제, 추가 공부, 기타)도 여기서 관리한다.',
    },
    {
      target: 'add',
      title: '블록 넣기',
      text: '고정 일정(학교, 교회, 학원)과 할 일을 넣는다. 고정 일정은 회색으로 모든 주에 표시되고, 할 일에는 마감일을 정한다.',
    },
    {
      target: 'timetable',
      title: '시간표에서 바로 다루기',
      text: isMobile
        ? '빈 칸을 누르면 그 시간으로 블록을 만든다. 블록을 길게 누른 뒤 끌면 옮겨지고, 블록의 위쪽이나 아래쪽 끝을 길게 누른 뒤 끌면 길이가 바뀐다.'
        : '빈 칸을 드래그하면 그 시간만큼 블록을 만든다. 블록 가운데를 끌면 옮겨지고, 위쪽이나 아래쪽 끝을 끌면 길이가 바뀐다. 겹치면 한 칸을 나눠서 나란히 보여준다.',
    },
    {
      target: 'timetable',
      title: '진행 상태 표시',
      text: '블록을 누르면 다 했음, 조금 남음, 못 했음 중 하나를 고를 수 있다. 다 했음을 고르면 할 일 목록에서 빠진다.',
    },
    {
      target: isMobile ? 'tab-tasks' : 'tasks',
      title: '할 일 목록',
      text: '마감일까지 해야 할 일이 마감이 가까운 순서로 보인다. 마감이 지난 일은 맨 위에 빨간색으로 표시된다.',
    },
    {
      target: 'week',
      title: isMobile ? '주와 요일 넘기기' : '주 넘기기',
      text: isMobile
        ? '이전 주, 다음 주 버튼으로 주를 넘기고, 요일 버튼으로 그날 시간표를 본다. 고정 일정은 모든 주에 그대로 있다.'
        : '이전 주, 다음 주 버튼으로 주를 넘긴다. 고정 일정은 모든 주에 그대로 있고, 할 일 블록은 넣은 날짜에만 보인다.',
    },
    {
      target: 'ai',
      title: 'AI 자동 스케줄',
      text: '블록을 넣을 때 "AI 데이터에 추가"를 체크하고 진행 상태를 표시하면 기록이 쌓인다. 기록이 충분히 모이면 남은 할 일을 자주 잘 해낸 시간대에 자동으로 배치한다.',
    },
    {
      target: 'settings',
      title: '알림 켜기',
      text: ios
        ? '설정에서 알림을 켠다. 아이폰은 Safari 아래쪽의 공유 버튼에서 "홈 화면에 추가"를 누른 뒤, 홈 화면의 아이콘으로 접속해야 알림을 켤 수 있다.'
        : '설정에서 알림을 켜면 블록 시작 전, 마감 전날, 아침에 알림이 온다.',
    },
    {
      title: '준비가 끝났다',
      text: '과목을 추가하고 고정 일정부터 넣어 보면 된다.',
    },
  ];
}

export default function Tutorial({ isMobile, onDone, onStep }) {
  const steps = buildSteps(isMobile);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const step = steps[i];

  useEffect(() => {
    if (onStep) onStep(step.target);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const measure = () => {
      if (!step.target) return setRect(null);
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      if (!el) return setRect(null);
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return setRect(null);
      const pad = 6;
      const top = Math.max(4, r.top - pad);
      const left = Math.max(4, r.left - pad);
      const bottom = Math.min(window.innerHeight - 4, r.bottom + pad);
      const right = Math.min(window.innerWidth - 4, r.right + pad);
      setRect({ top, left, width: right - left, height: bottom - top });
    };
    const t = setTimeout(measure, 60);
    measure();
    window.addEventListener('resize', measure);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', measure);
    };
  }, [i, step.target]);

  const last = i === steps.length - 1;

  // 말풍선 위치: 대상 아래 공간이 있으면 아래, 없으면 위, 큰 대상이면 화면 가운데
  let cardStyle = {};
  if (rect) {
    const vh = window.innerHeight;
    const cardH = 210;
    const big = rect.height > vh * 0.5;
    if (big) cardStyle = { top: '50%', transform: 'translateY(-50%)' };
    else if (rect.top + rect.height + cardH + 12 < vh) cardStyle = { top: rect.top + rect.height + 12 };
    else cardStyle = { top: Math.max(12, rect.top - cardH - 12) };
  }

  return (
    <div className="tour">
      {rect ? (
        <div className="tour-hole" style={rect} />
      ) : (
        <div className="tour-dim" />
      )}
      <div className={'tour-card' + (rect ? '' : ' center')} style={cardStyle} role="dialog" aria-label="튜토리얼">
        <div className="tour-count">{i + 1} / {steps.length}</div>
        <h3>{step.title}</h3>
        <p>{step.text}</p>
        <div className="tour-btns">
          {!last && <button className="btn ghost" onClick={onDone}>건너뛰기</button>}
          <span className="spacer" />
          {i > 0 && <button className="btn" onClick={() => setI(i - 1)}>이전</button>}
          <button className="btn primary" onClick={() => (last ? onDone() : setI(i + 1))}>
            {last ? '시작하기' : '다음'}
          </button>
        </div>
      </div>
    </div>
  );
}
