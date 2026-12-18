import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isIOS, isStandalone, enableNotifications, notificationsOn, notificationSupported } from '../lib/push.js';

// 따라 하면서 배우는 튜토리얼
// - 단계마다 정해진 버튼이나 영역 하나만 밝게 보이고, 그곳만 누를 수 있다. 나머지 화면은 막힌다.
// - 사용자가 그 기능을 실제로 써 보면(advance 조건) 다음 단계로 넘어간다.
// - sel: 강조할 요소의 CSS 선택자들. 찾은 요소들을 모두 감싸는 영역이 열린다.
// - advance: 'click'(강조한 곳을 누르면), 'next'(카드의 다음 버튼), 또는 (data, snap, env) => boolean
// - kind: 'link'(랜드와 이어진 그림), 'done'(랜드로 이동하기 버튼), 'notify'(알림 켜기 버튼)
// - tab: 모바일에서 그 단계를 보여 줄 탭
function buildSteps(isMobile) {
  const iosBrowser = isIOS() && !isStandalone();
  const T = (name) => `[data-tour="${name}"]`;
  const CLOSE = '.modal .modal-head [aria-label="닫기"]';
  const closed = (d, s, env) => !env.modal;
  return [
    {
      id: 'link',
      kind: 'link',
      advance: 'next',
      title: '텍사스 랜드와 연동된 플래너예요',
      text: '여기서 타이머로 공부하고 끝내면 1분에 1포인트가 쌓이고, 그 포인트로 텍사스 랜드에서 땅을 넓힐 수 있어요. 같은 구글 계정으로 로그인하면 따로 설정하지 않아도 이어져요.',
    },
    {
      id: 'intro',
      advance: 'next',
      title: '텍사스 플래너에 오신 걸 환영해요',
      text: '기능을 하나씩 직접 써 보면서 익혀 볼게요. 단계마다 밝게 보이는 곳만 누를 수 있어요. 안내대로 하면 자동으로 다음 단계로 넘어가요.',
    },
    {
      id: 'subjects',
      sel: [T('subjects')],
      advance: 'click',
      title: '과목 창 열기',
      text: '과목 버튼을 눌러 주세요. 과목마다 색을 정해 두면 시간표 블록이 그 색으로 칠해져요.',
    },
    {
      id: 'subject-add',
      sel: ['.modal .mgr .inline-add'],
      inModal: true,
      advance: (d, s) => d.subjects.filter((x) => !x.hidden).length > s.subjects,
      title: '과목 추가하기',
      text: '과목 이름을 적고 "추가"를 눌러 주세요. 예를 들어 "수학"이요.',
    },
    {
      id: 'subject-color',
      sel: ['.modal .mgr .swatch:not(.round):not(.static)', '.modal .mgr .picker'],
      inModal: true,
      advance: (d, s) => d.subjects.some((x) => s.colors[x.id] && s.colors[x.id] !== x.color),
      title: '과목 색 바꾸기',
      text: '색 동그라미를 누르면 색을 고를 수 있어요. 위 줄에서 색을, 아래 줄에서 진하기를 골라 주세요.',
    },
    {
      id: 'subjects-close',
      sel: [CLOSE],
      inModal: true,
      advance: closed,
      title: '과목 창 닫기',
      text: '오른쪽 위 X를 눌러 창을 닫아 주세요. 과목 순서는 나중에 이 창에서 손잡이를 끌어 바꿀 수 있어요.',
    },
    {
      id: 'add',
      sel: [T('add')],
      tab: 'table',
      advance: 'click',
      title: '블록 추가하기',
      text: (isMobile ? '+ 버튼' : '"블록 추가" 버튼') + '을 눌러 주세요. 여기서 할 일 블록과 고정 일정을 넣을 수 있어요.',
    },
    {
      id: 'fixed-tab',
      sel: ['.modal .seg button:nth-child(2)'],
      inModal: true,
      advance: 'click',
      title: '고정 일정 고르기',
      text: '"고정 일정"을 눌러 주세요. 학교나 학원처럼 매주 같은 시간에 반복되는 일정이에요.',
    },
    {
      id: 'fixed-form',
      sel: ['.modal'],
      inModal: true,
      big: true,
      advance: (d, s) => d.fixedBlocks.length > s.fixed,
      title: '고정 일정 넣기',
      text: '이름, 종류, 색, 요일, 시간을 정하고 저장해 주세요. 색을 고르지 않으면 회색이에요. 종류를 학원으로 고르면 수업이 끝날 때 "미적 1회-복습"처럼 회차가 붙은 할 일을 추가할지 물어봐요.',
    },
    {
      id: 'lock',
      sel: ['.blk.fixed .blk-lock'],
      tab: 'table',
      advance: 'click',
      title: '고정 일정 잠금 풀기',
      text: '고정 일정은 실수로 움직이지 않게 잠겨 있어요. 자물쇠를 눌러 잠금을 풀어 주세요. 풀면 옮기거나 길이를 바꿀 수 있고, 다시 누르면 잠겨요.',
    },
    {
      id: 'new-task',
      sel: [T('new-task')],
      tab: 'tasks',
      advance: 'click',
      title: '할 일 만들기',
      text: '"할 일 추가"를 눌러 주세요. 숙제나 공부할 거리를 할 일로 만들어 두고 시간표에 배치해요.',
    },
    {
      id: 'task-form',
      sel: ['.modal'],
      inModal: true,
      big: true,
      advance: (d, s) => d.tasks.length > s.tasks,
      title: '할 일 저장하기',
      text: '이름과 필요한 시간을 정하고 저장해 주세요. "시간표에 추가하기"가 켜져 있으면 만들자마자 가장 빠른 빈 시간에 들어가요. 마감일은 일주일 뒤로 자동으로 정해져요.',
    },
    {
      id: 'carry',
      sel: [T('carry')],
      tab: 'tasks',
      advance: (d, s) => d.blocks.length > s.blocks,
      title: '목록에서 끌어 넣기',
      text: '"시간표에 추가하기" 버튼을 누른 채로 시간표까지 끌고 가서 놓아 주세요. 놓는 곳에 필요한 시간만큼 블록이 들어가고, 뒤 일정과 겹치면 뒤 일정이 밀려요.',
    },
    {
      id: 'move',
      sel: [T('timetable')],
      tab: 'table',
      advance: (d, s) => d.blocks.some((b) => s.pos[b.id] && s.pos[b.id] !== `${b.date}|${b.start}|${b.end}`),
      title: '블록 옮기기',
      text: isMobile
        ? '색이 있는 블록을 길게 누른 뒤 위아래로 끌어 옮겨 주세요. 끝부분을 길게 눌러 끌면 길이가 바뀌어요.'
        : '색이 있는 블록을 위아래나 다른 요일로 끌어 옮겨 주세요. 위쪽이나 아래쪽 끝을 끌면 길이가 바뀌어요.',
    },
    {
      id: 'open-block',
      sel: ['.tt-cols .blk.block'],
      tab: 'table',
      advance: (d, s, env) => env.modal === 'block',
      title: '블록 열기',
      text: '블록을 한 번 눌러 열어 주세요. 시간이나 메모를 고치고, 타이머로 공부 시간을 잴 수 있어요.',
    },
    {
      id: 'timer-start',
      sel: ['.modal .tm-play'],
      inModal: true,
      advance: (d, s, env) => !!d.timer && env.timerView === 'full',
      title: '타이머 시작하기',
      text: '"공부 시작"을 눌러 주세요. 지금 할 일 카드의 재생 버튼으로도 바로 시작할 수 있어요.',
    },
    {
      id: 'timer-pause',
      sel: ['.focus [data-act="pause"]'],
      advance: (d) => !!d.timer && d.timer.state === 'break',
      title: '쉬기',
      text: '공부하는 동안 시간이 크게 보여요. 잠깐 쉴 때는 "쉬기"를 눌러 주세요. 쉰 시간은 따로 재요.',
    },
    {
      id: 'timer-resume',
      sel: ['.focus [data-act="resume"]'],
      advance: (d) => !!d.timer && d.timer.state === 'study',
      title: '다시 시작하기',
      text: '쉬는 동안에는 화면이 초록색이 돼요. 설정에서 정한 쉬는 시간이 지나면 알려 드려요. "다시 시작"을 눌러 주세요.',
    },
    {
      id: 'timer-min',
      sel: ['.focus [data-act="min"]'],
      advance: (d, s, env) => env.timerView === 'mini',
      title: '작게 보기',
      text: '"작게 보기"를 누르면 시간표를 보면서 계속 잴 수 있어요. 앱을 닫거나 다른 기기에서 열어도 타이머는 이어져요.',
    },
    {
      id: 'timer-stop',
      sel: [T('timer-mini') + ' [aria-label="끝내기"]'],
      advance: (d, s, env) => env.modal === 'timerEnd' || (!d.timer && !env.timerView),
      title: '타이머 끝내기',
      text: '위쪽 막대에서도 쉬기와 끝내기를 할 수 있어요. 끝내기 버튼을 눌러 주세요.',
    },
    {
      id: 'status',
      sel: ['.modal .es-sum', '.modal .rate'],
      inModal: true,
      advance: (d, s) => d.blocks.some((b) => s.status[b.id] !== undefined && (b.status || null) !== s.status[b.id]),
      title: '진행 상태 표시하기',
      text: '공부한 시간과 쉰 시간이 정리돼요. 동그라미를 움직여서 얼마나 했는지 골라 주세요. 0%는 못 했음, 100%는 다 했음이에요. 블록 왼쪽에 색으로 표시되고, 못 한 일은 다음 날 오늘 빈 시간에 넣을지 물어봐요.',
    },
    {
      id: 'now',
      sel: [T('now-card')],
      tab: 'table',
      advance: 'next',
      title: '지금 할 일',
      text: '시간표 위 카드에 지금 해야 할 일과 다음 일정이 보여요. 일이 끝나면 여기서 얼마나 했는지 물어봐요. 블록을 눌러도 언제든 표시할 수 있어요.',
    },
    isMobile
      ? {
          id: 'days',
          sel: ['.mnav-days'],
          tab: 'table',
          advance: 'click',
          title: '요일 바꾸기',
          text: '다른 요일을 눌러 주세요. 시간표를 옆으로 밀어도 요일이 바뀌어요. 위의 "다음 주"로 다음 주도 볼 수 있어요.',
        }
      : {
          id: 'week',
          sel: [T('week') + ' [aria-label="다음 주"]'],
          advance: 'click',
          title: '다음 주 보기',
          text: '화살표를 눌러 다음 주로 넘어가 보세요. 고정 일정은 매주 그대로 들어가 있어요.',
        },
    ...(isMobile
      ? []
      : [
          {
            id: 'today',
            sel: [T('week') + ' .btn.small'],
            advance: 'click',
            title: '이번 주로 돌아오기',
            text: '"오늘"을 누르면 언제든 이번 주로 돌아와요.',
          },
        ]),
    {
      id: 'stats',
      sel: [T('stats')],
      advance: (d, s, env) => env.modal === 'stats',
      title: '주간 통계 열기',
      text: '통계 버튼을 눌러 주세요.',
    },
    {
      id: 'stats-close',
      sel: [CLOSE],
      inModal: true,
      advance: closed,
      title: '주간 통계',
      text: '계획한 시간과 실제로 한 시간, 과목별과 요일별 공부 시간을 볼 수 있어요. 타이머로 잰 기록은 집중한 시간, 쉰 시간, 한 번에 집중한 시간, 시간대별 집중으로 따로 정리돼요. 다 봤으면 X를 눌러 닫아 주세요.',
    },
    {
      id: 'notify',
      kind: 'notify',
      sel: [T('settings')],
      advance: 'next',
      title: '알림 켜기',
      text: iosBrowser
        ? '아이폰은 Safari 아래쪽 공유 버튼에서 "홈 화면에 추가"를 누른 뒤, 홈 화면의 아이콘으로 접속해야 알림을 켤 수 있어요. 나중에 설정에서 켜 주세요.'
        : '알림을 켜 두면 블록 시작 전, 마감 전날, 아침에 알려 드려요. 아래 버튼을 눌러 알림을 허용해 주세요. 설정은 톱니바퀴 버튼에서 바꿀 수 있어요.',
      canEnable: !iosBrowser,
    },
    {
      id: 'done',
      kind: 'done',
      advance: 'next',
      title: '준비가 끝났어요',
      text: '타이머로 공부하면 텍사스 랜드에 포인트가 쌓여요. 지금 가서 시작할 땅을 골라 보세요. 진행 상태 기록이 쌓이면 AI 스케줄이 남은 할 일을 잘 해내는 시간에 자동으로 넣어 줘요. 튜토리얼은 설정에서 다시 볼 수 있어요.',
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
  const colors = {};
  for (const s of data.subjects) colors[s.id] = s.color;
  return {
    subjects: data.subjects.filter((x) => !x.hidden).length,
    fixed: data.fixedBlocks.length,
    tasks: data.tasks.length,
    blocks: data.blocks.length,
    pos,
    status,
    colors,
  };
}

function visible(el) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

// 선택자마다 보이는 첫 요소를 찾아 모두 감싸는 사각형
function findTargets(sel) {
  const els = [];
  for (const q of sel || []) {
    const el = [...document.querySelectorAll(q)].find(visible);
    if (el) els.push(el);
  }
  return els;
}

export default function Tutorial({ data, isMobile, modal, timerView, userId, onDone, onStep, hidden }) {
  const steps = useMemo(() => buildSteps(isMobile), [isMobile]);
  const [i, setI] = useState(0);
  const [snap, setSnap] = useState(() => makeSnapshot(data));
  const [rect, setRect] = useState(null);
  const [missing, setMissing] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notifyMsg, setNotifyMsg] = useState('');
  const step = steps[i];
  const last = i === steps.length - 1;
  const dataRef = useRef(data);
  dataRef.current = data;
  const iRef = useRef(i);
  iRef.current = i;
  const env = { modal: modal || null, timerView: timerView || null };

  function go(n) {
    setNotifyMsg('');
    setMissing(false);
    setRect(null);
    setSnap(makeSnapshot(dataRef.current));
    setI(n);
  }

  useEffect(() => {
    if (onStep) onStep(step.tab);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  // 해냈는지 확인 (데이터나 창 상태가 바뀔 때마다)
  const done = typeof step.advance === 'function' && step.advance(data, snap, env);
  useEffect(() => {
    if (!done) return;
    const at = i;
    const t = setTimeout(() => iRef.current === at && go(at + 1), 350);
    return () => clearTimeout(t);
  }, [done, i]); // eslint-disable-line react-hooks/exhaustive-deps

  // 강조한 곳을 누르면 넘어가는 단계
  useEffect(() => {
    if (step.advance !== 'click') return;
    const at = i;
    const on = (e) => {
      if (iRef.current !== at) return;
      const els = findTargets(step.sel);
      if (els.some((el) => el.contains(e.target))) setTimeout(() => iRef.current === at && go(at + 1), 120);
    };
    document.addEventListener('click', on, true);
    return () => document.removeEventListener('click', on, true);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  // 강조 영역 안이라도 정해진 요소가 아닌 곳(예: 옆의 삭제 버튼)은 누를 수 없게 막는다
  const guardOn = useRef(true);
  useEffect(() => {
    const on = (e) => {
      if (!guardOn.current || !step.sel) return;
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.closest('.tour-card, .psheet-back, .psheet, .tour-dock, .toast')) return;
      const els = findTargets(step.sel);
      if (!els.length) return;
      if (els.some((el) => el.contains(t))) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const types = ['pointerdown', 'mousedown', 'touchstart', 'click'];
    for (const ty of types) document.addEventListener(ty, on, { capture: true, passive: false });
    return () => {
      for (const ty of types) document.removeEventListener(ty, on, { capture: true });
    };
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  // 강조할 위치 계산 (화면이 바뀌어도 따라가도록 주기적으로)
  const scrolled = useRef(-1);
  useLayoutEffect(() => {
    let since = Date.now();
    const measure = () => {
      setPickerOpen(!!document.querySelector('.psheet-back'));
      const els = step.sel ? findTargets(step.sel) : [];
      if (!els.length) {
        setRect(null);
        if (step.sel && Date.now() - since > 2500) setMissing(true);
        return;
      }
      since = Date.now();
      setMissing(false);
      // 화면 밖에 있으면 한 번 보이게 스크롤
      if (scrolled.current !== i) {
        scrolled.current = i;
        const r0 = els[0].getBoundingClientRect();
        if (r0.top < 60 || r0.bottom > window.innerHeight - 60) els[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      let top = Infinity;
      let left = Infinity;
      let bottom = -Infinity;
      let right = -Infinity;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        top = Math.min(top, r.top);
        left = Math.min(left, r.left);
        bottom = Math.max(bottom, r.bottom);
        right = Math.max(right, r.right);
      }
      const pad = step.big ? 2 : 6;
      top = Math.max(2, top - pad);
      left = Math.max(2, left - pad);
      bottom = Math.min(window.innerHeight - 2, bottom + pad);
      right = Math.min(window.innerWidth - 2, right + pad);
      setRect((old) =>
        old && old.top === top && old.left === left && old.width === right - left && old.height === bottom - top
          ? old
          : { top, left, width: right - left, height: bottom - top },
      );
    };
    measure();
    const t = setInterval(measure, 250);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearInterval(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  async function turnOn() {
    const r = await enableNotifications(userId);
    setNotifyMsg(r.message);
    if (r.ok) setTimeout(() => go(i + 1), 900);
  }

  // 할 일을 들고 끄는 동안에는 가리지 않게 숨긴다
  if (hidden) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const counter = `${i + 1} / ${steps.length}`;
  const endBtn = !last && (
    <button className="btn ghost" onClick={onDone}>
      튜토리얼 끝내기
    </button>
  );

  // 창 안에서 시간이나 날짜를 고르는 중이면 그 선택창을 쓸 수 있게 비켜 준다
  // 단계에 없는 창이 열렸을 때도(예: 블록을 옮기다 눌러서 열림) 막지 않고 작은 안내만 띄운다
  const strayModal = env.modal && !step.inModal && !(step.advance && typeof step.advance === 'function' && done);
  guardOn.current = !(pickerOpen || strayModal);
  if (pickerOpen || strayModal) {
    return (
      <div className={'tour-dock' + (isMobile ? ' mobile' : '')} role="status">
        <span className="tour-dock-step">{step.title}</span>
        {!isMobile && (
          <span className="tour-dock-text">{strayModal ? '창을 닫으면 튜토리얼을 이어서 해요.' : step.text}</span>
        )}
      </div>
    );
  }

  const showNext = step.advance === 'next' || missing;

  // 카드 위치: 강조 영역의 위, 아래, 옆 중 남는 곳
  let cardStyle = {};
  let compact = false;
  if (rect) {
    const cardH = isMobile ? 200 : 220;
    const cardW = Math.min(380, vw - 24);
    if (rect.top + rect.height + cardH + 12 < vh) cardStyle = { top: rect.top + rect.height + 12 };
    else if (rect.top - cardH - 12 > 0) cardStyle = { top: rect.top - cardH - 12 };
    else if (!isMobile && rect.left + rect.width + cardW + 24 < vw)
      cardStyle = { top: Math.max(12, Math.min(rect.top, vh - cardH - 12)), left: rect.left + rect.width + 16, marginLeft: 0 };
    else if (!isMobile && rect.left - cardW - 24 > 0)
      cardStyle = { top: Math.max(12, Math.min(rect.top, vh - cardH - 12)), left: rect.left - cardW - 16, marginLeft: 0 };
    else {
      // 남는 곳이 없으면 작은 카드로 화면 위나 아래 끝에 붙인다
      compact = true;
      const above = rect.top;
      const below = vh - rect.top - rect.height;
      cardStyle = above >= below || below < 120 ? { top: 8 } : { bottom: 8 };
    }
  }

  // 강조 영역 바깥을 막는 판 4개 (강조 영역만 누를 수 있다)
  const blockers = rect
    ? [
        { top: 0, left: 0, width: vw, height: rect.top },
        { top: rect.top + rect.height, left: 0, width: vw, height: Math.max(0, vh - rect.top - rect.height) },
        { top: rect.top, left: 0, width: rect.left, height: rect.height },
        { top: rect.top, left: rect.left + rect.width, width: Math.max(0, vw - rect.left - rect.width), height: rect.height },
      ]
    : [{ top: 0, left: 0, width: vw, height: vh }];

  return (
    <div className="tour guided">
      {blockers.map((b, k) => (
        <div key={k} className="tour-block" style={b} />
      ))}
      {rect ? <div className="tour-hole" style={rect} /> : <div className="tour-dim" />}
      <div
        className={'tour-card' + (rect ? '' : ' center') + (compact ? ' compact' : '')}
        style={cardStyle}
        role="dialog"
        aria-label="튜토리얼"
      >
        <div className="tour-count">{counter}</div>
        <h3>{step.title}</h3>
        {step.kind === 'link' && (
          <div className="link-pic">
            <div className="from"><img src="/icon-192.png" alt="" /><b>텍사스 플래너</b><small>타이머로 공부</small></div>
            <span className="join">1분<br />= 1포인트</span>
            <div className="to"><img src="/land-icon.svg" alt="" /><b>텍사스 랜드</b><small>땅 넓히기</small></div>
          </div>
        )}
        <p>{step.text}</p>
        {step.kind === 'done' && (
          <a className="btn wide-btn land-go" href="https://land.texaschess.kr/" target="_blank" rel="noreferrer" onClick={onDone}>
            텍사스 랜드로 이동하기
          </a>
        )}
        {step.kind === 'notify' && step.canEnable && notificationSupported() && !notificationsOn() && (
          <button className="btn primary wide-btn" onClick={turnOn}>
            알림 켜기
          </button>
        )}
        {step.kind === 'notify' && notificationsOn() && <p className="tour-note">이미 알림이 켜져 있어요.</p>}
        {notifyMsg && <p className="tour-note">{notifyMsg}</p>}
        {missing && step.advance !== 'next' && <p className="tour-note">이 단계에서 쓸 버튼이 지금 화면에 없어서 다음으로 넘어갈 수 있어요.</p>}
        {(showNext || endBtn) && (
          <div className="tour-btns">
            {endBtn}
            <span className="spacer" />
            {showNext && (
              <button className="btn primary" onClick={() => (last ? onDone() : go(i + 1))}>
                {last ? '플래너 시작하기' : i === 0 ? '알겠어요' : '다음'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
