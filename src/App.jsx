import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isCloud } from './lib/firebase.js';
import { usePlanner } from './lib/usePlanner.js';
import {
  DAY_NAMES,
  SLOTS,
  addDays,
  weekDays,
  weekdayIndex,
  thisWeekStart,
  todayKey,
  nowSlotPosition,
  formatDate,
  itemsOnDate,
  conflictMessage,
  uid,
  weekStartOf,
  slotLabel,
  josa,
  nowWall,
  pendingAcademySessions,
} from './lib/data.js';
import { merge3 } from './lib/merge.js';
import { findConflicts } from './lib/layout.js';
import {
  registerServiceWorker,
  checkLocalNotifications,
  enableNotifications,
  notificationSupported,
  permission,
  needsRegister,
  isIOS,
  isStandalone,
} from './lib/push.js';
import { startUpdateWatcher, consumeUpdatedFlag } from './lib/update.js';
import { taskDrag, swallowNextClick } from './lib/dnd.js';
import { deadlineError, pushLaterBlocks, fixedOccupancy, durationLabel, completeAndCompact } from './lib/blocks.js';
import { addAcademyTasks, academyToastText } from './lib/academy.js';
import { AcademyPrompt, CarryOverPrompt, carryOverCandidates, NewsModal } from './components/Prompts.jsx';
import { NEWS, shouldShowNews } from './lib/news.js';
import NowCard from './components/NowCard.jsx';
import { startBackGuard, setExitHint, setBackBlocker } from './lib/back.js';
import { FocusScreen, MiniBar, TimerEndSheet, useBreakAlert, useLimitAlert } from './components/Timer.jsx';
import { createReporter, sendStudyState } from './lib/landReport.js';
import { startTimer, pauseTimer, resumeTimer, stopTimer, timerTotals, shortClock, enforceLimits, needsEnforce } from './lib/timer.js';
import { blockedMessage, stoppedMessage } from './lib/limits.js';
import StatsModal from './components/StatsModal.jsx';
import Timetable from './components/Timetable.jsx';
import BlockForm from './components/BlockForm.jsx';
import TaskForm from './components/TaskForm.jsx';
import TaskPanel from './components/TaskPanel.jsx';
import SubjectManager from './components/SubjectManager.jsx';
import Settings from './components/Settings.jsx';
import AiModal from './components/AiModal.jsx';
import Tutorial from './components/Tutorial.jsx';
import Login from './components/Login.jsx';

export default function App() {
  const [session, setSession] = useState(isCloud ? undefined : null);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (user) => setSession(user ? { user } : null));
  }, []);

  useEffect(() => {
    registerServiceWorker();
  }, []);

  if (isCloud && session === undefined) return <div className="loading">불러오는 중이에요</div>;
  if (isCloud && !session) return <Login />;

  const userId = session ? session.user.uid : null;
  return <Planner key={userId || 'local'} userId={userId} email={session ? session.user.email : ''} />;
}

function useIsMobile() {
  const q = '(max-width: 760px)';
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}

function Icon({ name }) {
  const p = {
    prev: <path d="M11 4L6 9l5 5" />,
    next: <path d="M7 4l5 5-5 5" />,
    plus: <path d="M9 3v12M3 9h12" />,
    book: <path d="M3 4.5C5 3.5 7 3.5 9 4.5v10c-2-1-4-1-6 0zM9 4.5c2-1 4-1 6 0v10c-2-1-4-1-6 0z" />,
    spark: <path d="M9 2.5l1.6 4.4 4.4 1.6-4.4 1.6L9 14.5l-1.6-4.4L3 8.5l4.4-1.6z" />,
    gear: (
      <>
        <path d="M6.86 3.72 L7.55 1.54 L10.45 1.54 L11.14 3.72 L11.23 3.75 L13.25 2.70 L15.30 4.75 L14.25 6.77 L14.28 6.86 L16.46 7.55 L16.46 10.45 L14.28 11.14 L14.25 11.23 L15.30 13.25 L13.25 15.30 L11.23 14.25 L11.14 14.28 L10.45 16.46 L7.55 16.46 L6.86 14.28 L6.77 14.25 L4.75 15.30 L2.70 13.25 L3.75 11.23 L3.72 11.14 L1.54 10.45 L1.54 7.55 L3.72 6.86 L3.75 6.77 L2.70 4.75 L4.75 2.70 L6.77 3.75 Z" />
        <circle cx="9" cy="9" r="2.3" />
      </>
    ),
    grid: <path d="M3 3h12v12H3zM3 7.5h12M3 11.5h12M7 3v12" />,
    list: <path d="M6 5h9M6 9h9M6 13h9M3 5h.01M3 9h.01M3 13h.01" />,
    chart: <path d="M3 15h12M5 15V9M9 15V4M13 15v-4" />,
    land: <path d="M9 2l6 3.5v7L9 16l-6-3.5v-7zM9 6.2l2.4 1.4v2.8L9 11.8l-2.4-1.4V7.6z" />,
  }[name];
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {p}
    </svg>
  );
}

function Planner({ userId, email }) {
  const { data, update, saveState, loadError, reload, isFresh } = usePlanner(userId, true);
  const isMobile = useIsMobile();
  const [today, setToday] = useState(todayKey());
  const [weekStart, setWeekStart] = useState(thisWeekStart());
  const [mobileDay, setMobileDay] = useState(weekdayIndex(todayKey()));
  const [tab, setTab] = useState('table');
  const [modal, setModal] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [tour, setTour] = useState(false);
  const [slide, setSlide] = useState(null);
  const [carry, setCarry] = useState(null);
  const [timerView, setTimerView] = useState('mini');
  const [flashIds, setFlashIds] = useState([]);
  const [toastBottom, setToastBottom] = useState(null);
  const ttRef = useRef(null);
  const carryRef = useRef(null);
  const [notifyBanner, setNotifyBanner] = useState(
    () => notificationSupported() && permission() === 'default' && !localStorage.getItem('sp:notifyAsked'),
  );
  const dataRef = useRef(null);
  dataRef.current = data;

  // action: { label, onClick } 을 넘기면 알림 안에 버튼(예: 되돌리기)이 생긴다
  const toast = useCallback((text, type = 'info', action = null) => {
    const id = uid();
    setToasts((t) => [...t.slice(-2), { id, text, type, action }]);
    const ms = action ? 6500 : type === 'warn' ? 4200 : 2600;
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms);
  }, []);

  // 알림 메시지 위치: 화면 아래쪽. 입력창이 열려 있으면 그 창의 버튼(과 경고 문구) 바로 위
  useLayoutEffect(() => {
    if (!modal) {
      setToastBottom(null);
      return;
    }
    const notes = document.querySelector('.modal-notes');
    const el = notes && notes.childElementCount ? notes : document.querySelector('.modal-foot');
    if (!el) return setToastBottom(null);
    setToastBottom(Math.max(16, window.innerHeight - el.getBoundingClientRect().top + 10));
  }, [modal, toasts]);

  // 새 버전 자동 업데이트 (입력창, 튜토리얼, 끌기 중이 아닐 때만 새로고침)
  const busyRef = useRef(false);
  busyRef.current = !!modal || tour || !!carry;
  useEffect(() => {
    if (consumeUpdatedFlag()) setTimeout(() => toast('새 버전으로 업데이트했어요.'), 600);
    return startUpdateWatcher(() => !busyRef.current && !document.querySelector('.blk.dragging'));
  }, [toast]);

  // 이미 알림을 허용한 기기는 로그인할 때마다 조용히 서버 알림에 다시 등록한다
  useEffect(() => {
    if (needsRegister(userId)) enableNotifications(userId);
  }, [userId]);

  // 날짜가 바뀌는 것(오전 5시)을 반영
  useEffect(() => {
    const t = setInterval(() => setToday(todayKey()), 60000);
    return () => clearInterval(t);
  }, []);

  // 처음 접속이면 튜토리얼
  const tutorialDone = data ? data.settings.tutorialDone : true;
  useEffect(() => {
    if (data && !tutorialDone) setTour(true);
  }, [data != null, tutorialDone]); // eslint-disable-line react-hooks/exhaustive-deps

  // 사이트가 열려 있는 동안 알림 확인 (서버 알림이 없는 기기용)
  useEffect(() => {
    const tick = () => dataRef.current && checkLocalNotifications(dataRef.current);
    const t = setInterval(tick, 30000);
    tick();
    return () => clearInterval(t);
  }, []);

  // 학원 수업이 끝났는지 확인: 자동 추가면 바로 할 일을 만들고, 아니면 물어본다
  const modalRef = useRef(null);
  modalRef.current = modal;
  const tourRef = useRef(false);
  tourRef.current = tour;
  useEffect(() => {
    const check = () => {
      const d = dataRef.current;
      if (!d || tourRef.current || !isFresh()) return;
      const auto = d.settings.academy && d.settings.academy.auto;
      const pending = pendingAcademySessions(d, nowWall(), 2);
      if (!pending.length) return;
      if (auto) {
        const picks = d.settings.academy;
        const all = [];
        update((x) => {
          for (const p of pending) all.push({ label: p.label, made: addAcademyTasks(x, p.fixedId, p.date, picks) });
        });
        for (const r of all) if (r.made.length) toast(academyToastText(r.label, r.made));
        return;
      }
      if (busyRef.current) return;
      setModal({ type: 'academy', session: pending[0] });
    };
    const t = setInterval(check, 30000);
    const first = setTimeout(check, 1200);
    return () => {
      clearInterval(t);
      clearTimeout(first);
    };
  }, [update, toast]);

  // 새 소식: 들어왔을 때 한 번만 보여 준다 (다른 창이나 튜토리얼, 큰 타이머 화면이 닫힌 뒤에)
  const newsWaiting = shouldShowNews(data) && !tour && !modal && !(data.timer && timerView === 'full');
  useEffect(() => {
    if (!newsWaiting) return;
    const t = setInterval(() => {
      if (modalRef.current || tourRef.current || !isFresh() || !shouldShowNews(dataRef.current)) return;
      clearInterval(t);
      setModal({ type: 'news' });
      update((x) => {
        x.settings.seenNews = NEWS.id;
      });
    }, 500);
    return () => clearInterval(t);
  }, [newsWaiting, isFresh, update]);

  // 하루 처음 열 때: 어제 못 한 일이 있으면 오늘 빈 시간에 넣을지 묻는다
  const lastCarryCheck = data ? data.settings.lastCarryCheck : null;
  useEffect(() => {
    if (!data || tour || modal) return;
    if (lastCarryCheck === today) return;
    const t = setInterval(() => {
      const d = dataRef.current;
      if (!d || modalRef.current || tourRef.current || !isFresh()) return;
      clearInterval(t);
      const items = carryOverCandidates(d, today);
      if (items.length) setModal({ type: 'carryover', items });
      else
        update((x) => {
          x.settings.lastCarryCheck = today;
        });
    }, 1500);
    return () => clearInterval(t);
  }, [data != null, lastCarryCheck, today, tour, modal]); // eslint-disable-line react-hooks/exhaustive-deps

  useBreakAlert(data, toast);
  useLimitAlert(data, toast);

  // 폰의 뒤로 가기: 한 번 더 눌러야 앱에서 나간다
  useEffect(() => {
    startBackGuard();
    setExitHint(() => toast('한 번 더 누르면 앱에서 나가요.'));
  }, [toast]);
  useEffect(() => {
    setBackBlocker(tour ? () => toast('튜토리얼 중에는 앱에서 나가지 않아요. 나가려면 먼저 튜토리얼을 끝내 주세요.') : null);
  }, [tour, toast]);

  // 공부 시간 한도(하루 16시간, 연속 8시간): 앱을 열 때와 타이머가 도는 동안 확인한다.
  // 한도에 닿으면 닿은 시각까지만 기록하고 타이머를 끝낸다. 오전 5시를 넘기면 기록을 날짜별로 나눈다.
  const timerOn = !!(data && data.timer);
  useEffect(() => {
    if (!timerOn) return;
    const check = () => {
      // 다른 기기에서 이미 끝낸 타이머일 수 있으니 서버 내용을 받은 뒤에 확인한다
      if (!isFresh() || !needsEnforce(dataRef.current)) return;
      let res = null;
      update((d) => {
        res = enforceLimits(d);
      });
      if (!res || !res.stopped) return;
      setTimerView('mini');
      toast(stoppedMessage(res.stopped.reason), 'warn');
      if (res.stopped.log) setModal((m) => (m && m.type !== 'block' ? m : { type: 'timerEnd', log: res.stopped.log }));
    };
    check();
    const t = setInterval(check, 2000);
    return () => clearInterval(t);
  }, [timerOn, update, toast]);

  // 공부 땅따먹기 서버에 공부를 시작하고 멈춘 것을 알린다 (로그인했을 때만)
  const studying = !!(data && data.timer && data.timer.state === 'study');
  const landReport = useRef(null);
  useEffect(() => {
    if (!userId || !auth) return;
    const reporter = createReporter((on) => sendStudyState(() => auth.currentUser.getIdToken(), on), 30000);
    landReport.current = reporter;
    window.addEventListener('online', reporter.retry);
    return () => {
      window.removeEventListener('online', reporter.retry);
      reporter.dispose();
      landReport.current = null;
    };
  }, [userId]);
  useEffect(() => {
    if (landReport.current) landReport.current.set(studying);
  }, [studying, userId]);

  // 타이머가 도는 동안 탭 제목에 시간을 보여 준다
  useEffect(() => {
    if (!timerOn) {
      document.title = '텍사스 플래너';
      return;
    }
    const tick = () => {
      const d = dataRef.current;
      if (!d || !d.timer) return;
      const task = d.tasks.find((x) => x.id === d.timer.taskId);
      const tot = timerTotals(d.timer);
      document.title = `${d.timer.state === 'break' ? '쉬는 중' : shortClock(tot.studyMs)} · ${d.timer.title || (task ? task.title : '공부')}`;
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [timerOn]);

  if (!data) {
    return (
      <div className="loading">
        {loadError ? (
          <>
            <p>{loadError}</p>
            <button className="btn" onClick={reload}>다시 시도</button>
          </>
        ) : (
          '불러오는 중이에요'
        )}
      </div>
    );
  }

  const week = weekDays(weekStart);
  const shownDays = isMobile ? [week[mobileDay]] : week;
  const rowH = isMobile ? 34 : 26;
  const nowSlot = nowSlotPosition();

  function defaultRange(date) {
    const s = date === today ? Math.min(SLOTS - 2, Math.max(0, Math.ceil(nowSlot))) : 26; // 18:00
    return { start: s, end: s + 2 };
  }

  function openNewBlock(extra = {}) {
    const date = extra.date || (isMobile ? week[mobileDay] : week.includes(today) ? today : week[0]);
    setModal({ type: 'block', init: { mode: 'new', date, ...defaultRange(date), ...extra } });
  }

  function slideTo(dir) {
    setSlide({ dir, n: Date.now() });
  }

  function changeWeek(n) {
    slideTo(n > 0 ? 'next' : 'prev');
    setWeekStart((w) => addDays(w, n * 7));
  }

  function pickDay(i) {
    if (i === mobileDay) return;
    slideTo(i > mobileDay ? 'next' : 'prev');
    setMobileDay(i);
  }

  function goToday() {
    const ws = thisWeekStart();
    const wd = weekdayIndex(todayKey());
    const cur = isMobile ? addDays(weekStart, mobileDay) : weekStart;
    const target = isMobile ? addDays(ws, wd) : ws;
    if (target !== cur) slideTo(target > cur ? 'next' : 'prev');
    setWeekStart(ws);
    setMobileDay(wd);
  }

  async function turnOnNotifications() {
    localStorage.setItem('sp:notifyAsked', '1');
    setNotifyBanner(false);
    const r = await enableNotifications(userId);
    toast(r.message, r.ok ? 'info' : 'warn');
  }

  function dismissNotifyBanner() {
    localStorage.setItem('sp:notifyAsked', '1');
    setNotifyBanner(false);
  }

  // fn으로 바꾸고, 그때 바꾼 것만 되돌리는 버튼을 돌려준다 (그 뒤에 한 일은 그대로 둔다)
  function updateWithUndo(fn) {
    const pick = (d) => ({ blocks: d.blocks, fixedBlocks: d.fixedBlocks, tasks: d.tasks });
    const before = pick(data);
    let after = before;
    update((d) => {
      fn(d);
      after = pick(d);
    });
    return {
      label: '되돌리기',
      onClick: () => update((d) => Object.assign(d, structuredClone(merge3(after, before, pick(d))))),
    };
  }

  function isPastSlot(date, start) {
    return date < today || (date === today && start < Math.floor(nowSlotPosition()));
  }

  function changeItem(item, { date, start, end }) {
    if (item.kind === 'block') {
      const task = data.tasks.find((t) => t.id === item.taskId);
      const err = deadlineError(task, date);
      if (err) {
        toast(err, 'warn');
        return;
      }
    }
    const others = itemsOnDate(data, date);
    const conflicts = findConflicts(others, start, end, item.kind === 'fixed' ? `f:${item.id}:${date}` : item.uid);
    // 고정 일정을 다른 요일로 끌면 그 요일만 바꾼다. 이미 있는 요일로는 옮길 수 없다.
    const from = weekdayIndex(item.date);
    const to = weekdayIndex(date);
    const fixed = item.kind === 'fixed' && data.fixedBlocks.find((x) => x.id === item.id);
    const dayTaken = !!fixed && from !== to && fixed.days.includes(to);
    if (dayTaken && fixed.start === start && fixed.end === end) {
      toast(`${DAY_NAMES[to]}요일에는 이미 같은 일정이 있어서 옮기지 않았어요.`, 'warn');
      return;
    }
    const undo = updateWithUndo((d) => {
      if (item.kind === 'fixed') {
        const fb = d.fixedBlocks.find((x) => x.id === item.id);
        if (!fb) return;
        fb.start = start;
        fb.end = end;
        if (from !== to && !dayTaken) fb.days = fb.days.map((x) => (x === from ? to : x)).sort((a, b) => a - b);
      } else {
        const b = d.blocks.find((x) => x.id === item.id);
        if (!b) return;
        Object.assign(b, { date, start, end });
      }
    });
    if (navigator.vibrate) navigator.vibrate(8);
    let msg = `${formatDate(date)} ${slotLabel(start)}~${slotLabel(end)}로 옮겼어요.`;
    if (fixed) {
      msg = '고정 일정이 모든 주에서 함께 바뀌었어요.';
      if (dayTaken) msg = `시간만 바꿨어요. ${DAY_NAMES[to]}요일에는 이미 같은 일정이 있어요.`;
      else if (from !== to) msg = `고정 일정을 ${DAY_NAMES[from]}요일에서 ${DAY_NAMES[to]}요일로 옮겼어요. 모든 주에 적용돼요.`;
    }
    if (conflicts.length) msg = conflictMessage(conflicts);
    if (item.kind === 'block' && isPastSlot(date, start)) msg += ' 지난 시간이에요.';
    toast(msg, conflicts.length || dayTaken ? 'warn' : 'info', undo);
  }

  // 할 일을 시간표에 놓기 (끌어다 놓기, 목록에서 들고 오기)
  // - 필요한 시간 길이로 놓은 자리에 그대로 넣는다 (고정 일정 위면 나란히 표시)
  // - 그날 뒤쪽 할 일과 겹치면 뒤 일정을 모두 뒤로 민다
  function dropTask(taskId, date, slot) {
    const task = data.tasks.find((t) => t.id === taskId);
    const err = deadlineError(task, date);
    if (err) {
      toast(err, 'warn');
      return;
    }
    const len = (task && task.duration) || 1;
    const start = Math.max(0, Math.min(slot, SLOTS - len));
    const id = uid();
    const onFixed = fixedOccupancy(data, date).slice(start, start + len).some(Boolean);
    let pushed = { moved: 0, overflow: 0 };
    const undo = updateWithUndo((d) => {
      d.blocks.push({
        id,
        taskId,
        date,
        start,
        end: start + len,
        status: null,
        notifyBefore: d.settings.notify.defaultBefore ?? null,
      });
      pushed = pushLaterBlocks(d, date, [id]);
    });
    if (navigator.vibrate) navigator.vibrate(12);
    flash([id]);
    let msg = `${josa(task ? task.title : '할 일', '를', '을')} ${slotLabel(start)}~${slotLabel(start + len)}에 넣었어요.`;
    if (onFixed) msg += ' 고정 일정과 나란히 표시돼요.';
    if (pushed.moved) msg += ` 뒤 일정 ${pushed.moved}개를 뒤로 밀었어요.`;
    if (pushed.overflow) msg += ` ${pushed.overflow}개는 하루 안에 다 못 밀어서 겹쳐 있어요.`;
    if (isPastSlot(date, start)) msg += ' 지난 시간이에요.';
    toast(msg, pushed.overflow ? 'warn' : 'info', undo);
  }

  function placeTask(taskId) {
    setTab('table');
    const task = data.tasks.find((t) => t.id === taskId);
    const date = isMobile ? week[mobileDay] : week.includes(today) ? today : week[0];
    const r = defaultRange(date);
    const len = task && task.duration ? task.duration : r.end - r.start;
    openNewBlock({ taskId, date, start: r.start, end: Math.min(SLOTS, r.start + len) });
  }

  function flash(ids) {
    setFlashIds(ids);
    setTimeout(() => setFlashIds([]), 3400);
  }

  // 블록을 만든 뒤 그 날짜로 시간표를 옮기고 블록을 보여준다
  function reveal(date, start, ids) {
    setModal(null);
    setTab('table');
    const ws = weekStartOf(date);
    if (ws !== weekStart) slideTo(ws > weekStart ? 'next' : 'prev');
    setWeekStart(ws);
    setMobileDay(weekdayIndex(date));
    flash(ids || []);
    setTimeout(() => ttRef.current && ttRef.current.scrollToSlot(start), 80);
  }

  // 지금 할 일 카드에서 진행 상태 바꾸기 (입력창의 상태 버튼과 같은 동작)
  // 타이머
  const timer = {
    start(blockId) {
      let finished = null;
      let blocked = null;
      let stopped = null;
      update((d) => {
        stopped = enforceLimits(d).stopped;
        const r = startTimer(d, blockId);
        finished = r.finished;
        blocked = r.blocked;
      });
      if (blocked) {
        toast(blockedMessage(blocked), 'warn');
        if (stopped) setTimerView('mini');
        return;
      }
      if (stopped) toast(stoppedMessage(stopped.reason), 'warn');
      if (finished) toast(`하던 타이머를 끝내고 기록했어요. (${shortClock(finished.studyMs)})`);
      if (modal && modal.type === 'block') setModal(null);
      setTimerView('full');
    },
    pause() {
      update((d) => pauseTimer(d));
    },
    resume() {
      let blocked = null;
      let stopped = null;
      update((d) => {
        stopped = enforceLimits(d).stopped;
        blocked = resumeTimer(d).blocked;
      });
      if (stopped) {
        setTimerView('mini');
        toast(stoppedMessage(stopped.reason), 'warn');
      } else if (blocked) toast(blockedMessage(blocked), 'warn');
    },
    stop() {
      let log = null;
      let stopped = null;
      update((d) => {
        stopped = enforceLimits(d).stopped;
        log = stopped ? stopped.log : stopTimer(d);
      });
      setTimerView('mini');
      if (stopped) toast(stoppedMessage(stopped.reason), 'warn');
      if (log) setModal({ type: 'timerEnd', log });
      else if (stopped) {
        if (modal && modal.type === 'block') setModal(null);
      } else {
        if (modal && modal.type === 'block') setModal(null);
        toast('공부한 시간이 너무 짧아서 기록하지 않았어요.');
      }
    },
    expand() {
      if (modal && modal.type === 'block') setModal(null);
      setTimerView('full');
    },
  };

  function setBlockStatus(blockId, st, force = false) {
    const block = data.blocks.find((b) => b.id === blockId);
    if (!block) return;
    const next = force ? st : block.status === st ? null : st;
    const prevTask = data.tasks.find((x) => x.id === block.taskId);
    let result = { removed: 0, moved: 0 };
    const undo = updateWithUndo((d) => {
      const b = d.blocks.find((x) => x.id === blockId);
      if (b) b.status = next;
      const t = d.tasks.find((x) => x.id === block.taskId);
      if (t) {
        if (next === 'done') t.done = true;
        else if (next === 'partial' || next === 'missed') t.done = false;
      }
      if (next === 'done') result = completeAndCompact(d, blockId);
    });
    if (next === 'done' && result.removed) {
      toast(
        `뒤쪽에 있던 같은 할 일 블록 ${result.removed}개를 지웠어요.` + (result.moved ? ` 그날 일정 ${result.moved}개를 앞으로 당겼어요.` : ''),
        'info',
        undo,
      );
    } else if (next) {
      toast(`"${prevTask ? prevTask.title : '블록'}" 진행 상태를 바꿨어요.`, 'info', undo);
    } else {
      toast('진행 상태 표시를 지웠어요.', 'info', undo);
    }
  }

  // 카드를 누르면 오늘로 가서 그 일정을 보여준다
  function showNowItem(it) {
    reveal(it.date || today, it.start, [it.id]);
  }

  function toggleLock(fixedId) {
    const fb = data.fixedBlocks.find((x) => x.id === fixedId);
    if (!fb) return;
    const nowLocked = fb.locked !== false;
    update((d) => {
      const x = d.fixedBlocks.find((y) => y.id === fixedId);
      if (x) x.locked = !nowLocked;
    });
    toast(nowLocked ? '잠금을 풀었어요. 이제 옮기거나 길이를 바꿀 수 있어요.' : '다시 잠갔어요.');
  }

  function swipeDay(dir) {
    if (dir === 'next') {
      if (mobileDay === 6) {
        slideTo('next');
        setWeekStart((w) => addDays(w, 7));
        setMobileDay(0);
      } else pickDay(mobileDay + 1);
    } else if (mobileDay === 0) {
      slideTo('prev');
      setWeekStart((w) => addDays(w, -7));
      setMobileDay(6);
    } else pickDay(mobileDay - 1);
  }

  // 할 일 목록의 "시간표에 넣기/추가하기" 버튼을 누른 채로 끌어서 바로 배치
  function startCarry(taskId, e) {
    const task = data.tasks.find((t) => t.id === taskId);
    if (!task || task.done || carryRef.current) return;
    if (e.button !== undefined && e.button !== 0) return;
    const len = task.duration || 1;
    const st = { taskId, len, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, t0: Date.now(), moved: false };
    carryRef.current = st;
    taskDrag.carrying = true;
    if (isMobile) setTab('table');
    setCarry({ taskId, len, x: e.clientX, y: e.clientY, title: task.title });
    const blockScroll = (ev) => ev.preventDefault();
    const move = (ev) => {
      if (ev.pointerId !== st.pointerId) return;
      if (Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) > 8) st.moved = true;
      setCarry((c) => c && { ...c, x: ev.clientX, y: ev.clientY });
      if (ttRef.current) ttRef.current.edgeScroll(ev.clientY, () => setCarry((c) => c && { ...c }));
    };
    const end = (ev) => {
      if (ev.pointerId !== st.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('touchmove', blockScroll);
      carryRef.current = null;
      taskDrag.carrying = false;
      if (ttRef.current) ttRef.current.edgeScroll(null);
      setCarry(null);
      if (ev.type === 'pointercancel') return;
      const quick = !st.moved && Date.now() - st.t0 < 350;
      if (ev.pointerType === 'touch') swallowNextClick();
      if (quick) {
        placeTask(taskId);
        return;
      }
      const pt = ttRef.current ? ttRef.current.pointToSlot(ev.clientX, ev.clientY, len) : null;
      if (!pt) {
        if (st.moved) toast('시간표 위에서 손을 떼야 넣을 수 있어요.', 'warn');
        else placeTask(taskId);
        return;
      }
      dropTask(taskId, pt.date, pt.start);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('touchmove', blockScroll, { passive: false });
    if (navigator.vibrate) navigator.vibrate(10);
  }

  const closeModal = () => setModal(null);
  const weekLabel = `${formatDate(week[0], false)} ~ ${formatDate(week[6], false)}`;
  const saveText = { saved: '저장됨', saving: '저장 중', error: '저장 실패, 다시 시도 중' }[saveState];

  const headerButtons = (
    <div className="head-actions">
      <button className="btn primary" data-tour="add" onClick={() => openNewBlock()}>
        <Icon name="plus" /> <span className="lbl">블록 추가</span>
      </button>
      <button className="btn" data-tour="subjects" onClick={() => setModal({ type: 'subjects' })}>
        <Icon name="book" /> <span className="lbl">과목</span>
      </button>
      <button className="btn" data-tour="ai" onClick={() => setModal({ type: 'ai' })}>
        <Icon name="spark" /> <span className="lbl">AI 스케줄</span>
      </button>
      <button className="btn" data-tour="stats" onClick={() => setModal({ type: 'stats' })}>
        <Icon name="chart" /> <span className="lbl">통계</span>
      </button>
      <a className="btn" href="https://land.texaschess.kr/" target="_blank" rel="noreferrer" title="texasland 열기">
        <Icon name="land" /> <span className="lbl">texasland</span>
      </a>
      <button className="btn icon-only" data-tour="settings" onClick={() => setModal({ type: 'settings' })} aria-label="설정">
        <Icon name="gear" />
      </button>
    </div>
  );

  return (
    <div className={'app' + (isMobile ? ' is-mobile' : '')}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" />
          <h1>텍사스 플래너</h1>
          <span className={'save ' + saveState}>{isCloud ? saveText : '로컬 저장'}</span>
        </div>
        {!isMobile && (
          <div className="weeknav" data-tour="week">
            <button className="btn icon-only" onClick={() => changeWeek(-1)} aria-label="이전 주"><Icon name="prev" /></button>
            <span className="week-label">{weekLabel}</span>
            <button className="btn icon-only" onClick={() => changeWeek(1)} aria-label="다음 주"><Icon name="next" /></button>
            <button className="btn small" onClick={goToday}>오늘</button>
          </div>
        )}
        {isMobile ? (
          <div className="head-actions">
            <button className="btn icon-only" data-tour="subjects" onClick={() => setModal({ type: 'subjects' })} aria-label="과목"><Icon name="book" /></button>
            <button className="btn icon-only" data-tour="ai" onClick={() => setModal({ type: 'ai' })} aria-label="AI 스케줄"><Icon name="spark" /></button>
            <button className="btn icon-only" data-tour="stats" onClick={() => setModal({ type: 'stats' })} aria-label="주간 통계"><Icon name="chart" /></button>
            <a className="btn icon-only" href="https://land.texaschess.kr/" target="_blank" rel="noreferrer" aria-label="texasland 열기"><Icon name="land" /></a>
            <button className="btn icon-only" data-tour="settings" onClick={() => setModal({ type: 'settings' })} aria-label="설정"><Icon name="gear" /></button>
          </div>
        ) : (
          headerButtons
        )}
      </header>
      {data.timer && timerView !== 'full' && (
        <MiniBar data={data} onExpand={timer.expand} onPause={timer.pause} onResume={timer.resume} onStop={timer.stop} />
      )}

      {notifyBanner && !tour && (
        <div className="banner">
          {isIOS() && !isStandalone() ? (
            <>
              <span>아이폰은 홈 화면에 추가하면 알림을 받을 수 있어요.</span>
              <button className="btn small" onClick={() => setModal({ type: 'settings' })}>방법 보기</button>
            </>
          ) : (
            <>
              <span>블록 시작 전, 마감 전날, 아침에 알림을 받으려면 알림을 켜 주세요.</span>
              <button className="btn small primary" onClick={turnOnNotifications}>알림 켜기</button>
            </>
          )}
          <button className="btn small ghost" onClick={dismissNotifyBanner}>나중에</button>
        </div>
      )}

      {isMobile && tab === 'table' && (
        <div className="mnav" data-tour="week">
          <div className="mnav-week">
            <button className="btn small" onClick={() => changeWeek(-1)}><Icon name="prev" /> 이전 주</button>
            <button className="week-label link" onClick={goToday}>{weekLabel}</button>
            <button className="btn small" onClick={() => changeWeek(1)}>다음 주 <Icon name="next" /></button>
          </div>
          <div className="mnav-days">
            {week.map((d, i) => (
              <button
                key={d}
                className={'dbtn' + (i === mobileDay ? ' on' : '') + (d === today ? ' today' : '')}
                onClick={() => pickDay(i)}
              >
                <span>{DAY_NAMES[i]}</span>
                <small>{Number(d.slice(8))}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      <main className="main">
        {(!isMobile || tab === 'table') && (
          <div className="ttwrap">
          <NowCard data={data} today={today} nowSlot={nowSlot} onStatus={setBlockStatus} onShow={showNowItem} onPlay={timer.start} />
          <Timetable
            data={data}
            days={shownDays}
            today={today}
            rowH={rowH}
            isMobile={isMobile}
            onTapEmpty={(date, start, end) => setModal({ type: 'block', init: { mode: 'new', date, start, end } })}
            onOpenItem={(it) =>
              setModal({
                type: 'block',
                init: it.kind === 'fixed' ? { mode: 'edit-fixed', fixedId: it.id, date: it.date } : { mode: 'edit-block', blockId: it.id },
              })
            }
            onChangeItem={changeItem}
            onDropTask={dropTask}
            onToggleLock={toggleLock}
            onLockedDrag={() => toast('고정 일정은 잠겨 있어요. 오른쪽 위 자물쇠를 눌러 잠금을 풀어 주세요.', 'warn')}
            onSwipe={swipeDay}
            carry={carry}
            flashIds={flashIds}
            ref={ttRef}
            slideDir={slide ? slide.dir : null}
          />
          </div>
        )}
        {(!isMobile || tab === 'tasks') && (
          <TaskPanel
            data={data}
            update={update}
            today={today}
            isMobile={isMobile}
            toast={toast}
            onNewTask={() => setModal({ type: 'task', taskId: null })}
            onEditTask={(id) => setModal({ type: 'task', taskId: id })}
            onPlaceTask={placeTask}
            onCarryStart={startCarry}
          />
        )}
      </main>

      {isMobile && (
        <>
          {tab === 'table' && (
            <button className="fab" data-tour="add" onClick={() => openNewBlock()} aria-label="블록 추가">
              <Icon name="plus" />
            </button>
          )}
          <nav className="tabbar">
            <button className={tab === 'table' ? 'on' : ''} onClick={() => setTab('table')}>
              <Icon name="grid" /> 시간표
            </button>
            <button className={tab === 'tasks' ? 'on' : ''} data-tour="tab-tasks" onClick={() => setTab('tasks')}>
              <Icon name="list" /> 할 일
            </button>
          </nav>
        </>
      )}

      {modal && modal.type === 'block' && (
        <BlockForm
          key={JSON.stringify(modal.init)}
          data={data}
          update={update}
          init={modal.init}
          toast={toast}
          onClose={closeModal}
          onReinsert={(taskId) => placeTask(taskId)}
          onPlaced={reveal}
          today={today}
          nowSlot={nowSlot}
          timer={timer}
        />
      )}
      {modal && modal.type === 'news' && <NewsModal onClose={closeModal} />}
      {modal && modal.type === 'timerEnd' && (
        <TimerEndSheet
          data={data}
          log={modal.log}
          onStatus={(id, k) => {
            closeModal();
            setBlockStatus(id, k, true);
          }}
          onClose={closeModal}
        />
      )}
      {data.timer && timerView === 'full' && (
        <FocusScreen data={data} onMin={() => setTimerView('mini')} onPause={timer.pause} onResume={timer.resume} onStop={timer.stop} />
      )}
      {modal && modal.type === 'task' && (
        <TaskForm
          data={data}
          update={update}
          taskId={modal.taskId}
          today={today}
          nowSlot={nowSlot}
          toast={toast}
          onClose={closeModal}
          onPlace={placeTask}
          onPlaced={reveal}
        />
      )}
      {modal && modal.type === 'subjects' && (
        <SubjectManager data={data} update={update} toast={toast} onClose={closeModal} />
      )}
      {modal && modal.type === 'settings' && (
        <Settings
          data={data}
          update={update}
          userId={userId}
          email={email}
          toast={toast}
          onClose={closeModal}
          onTutorial={() => {
            setModal(null);
            setTab('table');
            setTour(true);
          }}
        />
      )}
      {modal && modal.type === 'academy' && (
        <AcademyPrompt key={modal.session.key} data={data} update={update} session={modal.session} toast={toast} onClose={closeModal} />
      )}
      {modal && modal.type === 'carryover' && (
        <CarryOverPrompt
          data={data}
          update={update}
          items={modal.items}
          today={today}
          nowSlot={nowSlot}
          toast={toast}
          onClose={closeModal}
          onPlaced={reveal}
        />
      )}
      {modal && modal.type === 'stats' && <StatsModal data={data} today={today} onClose={closeModal} />}
      {modal && modal.type === 'ai' && (
        <AiModal data={data} update={update} today={today} nowSlot={nowSlot} toast={toast} onClose={closeModal} />
      )}

      {tour && (
        <Tutorial
          data={data}
          userId={userId}
          modal={modal ? modal.type : null}
          timerView={data.timer ? timerView : null}
          hidden={!!carry}
          isMobile={isMobile}
          onStep={(t) => {
            if (isMobile && (t === 'tasks' || t === 'table')) setTab(t);
          }}
          onDone={() => {
            setTour(false);
            localStorage.setItem('sp:notifyAsked', '1');
            setNotifyBanner(false);
            if (!data.settings.tutorialDone) {
              update((d) => {
                d.settings.tutorialDone = true;
                d.settings.seenNews = NEWS.id; // 처음 온 사람에게는 지난 소식을 보여 주지 않는다
              });
            }
          }}
        />
      )}

      {carry && (
        <div className="carry-chip" style={{ left: carry.x, top: carry.y }}>
          {carry.title} · {durationLabel(carry.len)}
        </div>
      )}

      <div
        className="toasts"
        style={
          data.timer && timerView === 'full'
            ? { top: 'max(72px, calc(env(safe-area-inset-top) + 60px))', bottom: 'auto' }
            : toastBottom != null
              ? { bottom: toastBottom }
              : undefined
        }
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={'toast ' + t.type + (t.action ? ' has-action' : '')}
            onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))}
            title="눌러서 닫기"
          >
            {t.text}
            {t.action && (
              <button
                className="toast-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  t.action.onClick();
                  setToasts((list) => list.filter((x) => x.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
