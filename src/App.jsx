import { useCallback, useEffect, useRef, useState } from 'react';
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
} from './lib/data.js';
import { findConflicts } from './lib/layout.js';
import {
  registerServiceWorker,
  checkLocalNotifications,
  enableNotifications,
  notificationSupported,
  permission,
  serverPushActive,
  isIOS,
  isStandalone,
} from './lib/push.js';
import { deadlineError } from './lib/blocks.js';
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
        <path d="M7.6 1.8h2.8l.4 2a5.3 5.3 0 0 1 1.3.75l1.9-.7 1.4 2.43-1.55 1.3a5.4 5.4 0 0 1 0 1.5l1.55 1.3-1.4 2.43-1.9-.7a5.3 5.3 0 0 1-1.3.75l-.4 2H7.6l-.4-2a5.3 5.3 0 0 1-1.3-.75l-1.9.7-1.4-2.43 1.55-1.3a5.4 5.4 0 0 1 0-1.5L2.6 6.28 4 3.85l1.9.7a5.3 5.3 0 0 1 1.3-.75z" />
        <circle cx="9" cy="9" r="2.2" />
      </>
    ),
    grid: <path d="M3 3h12v12H3zM3 7.5h12M3 11.5h12M7 3v12" />,
    list: <path d="M6 5h9M6 9h9M6 13h9M3 5h.01M3 9h.01M3 13h.01" />,
  }[name];
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {p}
    </svg>
  );
}

function Planner({ userId, email }) {
  const { data, update, saveState, loadError, reload } = usePlanner(userId, true);
  const isMobile = useIsMobile();
  const [today, setToday] = useState(todayKey());
  const [weekStart, setWeekStart] = useState(thisWeekStart());
  const [mobileDay, setMobileDay] = useState(weekdayIndex(todayKey()));
  const [tab, setTab] = useState('table');
  const [modal, setModal] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [tour, setTour] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [slide, setSlide] = useState(null);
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

  // 이미 알림을 허용한 기기는 로그인할 때마다 조용히 서버 알림에 다시 등록한다
  useEffect(() => {
    if (permission() === 'granted' && userId && !serverPushActive()) enableNotifications(userId);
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

  useEffect(() => {
    const on = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);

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
    update((d) => {
      if (item.kind === 'fixed') {
        const fb = d.fixedBlocks.find((x) => x.id === item.id);
        if (!fb) return;
        fb.start = start;
        fb.end = end;
        if (date !== item.date && fb.days.length === 1) fb.days = [weekdayIndex(date)];
      } else {
        const b = d.blocks.find((x) => x.id === item.id);
        if (!b) return;
        Object.assign(b, { date, start, end });
      }
    });
    if (conflicts.length) toast(conflictMessage(conflicts), 'warn');
    else if (item.kind === 'fixed') toast('고정 일정이 모든 주에서 함께 바뀌었어요.');
  }

  function dropTask(taskId, date, slot) {
    const err = deadlineError(data.tasks.find((t) => t.id === taskId), date);
    if (err) {
      toast(err, 'warn');
      return;
    }
    const start = Math.min(slot, SLOTS - 2);
    const end = start + 2;
    const conflicts = findConflicts(itemsOnDate(data, date), start, end, null);
    update((d) => {
      d.blocks.push({
        id: uid(),
        taskId,
        date,
        start,
        end,
        status: null,
        notifyBefore: d.settings.notify.defaultBefore ?? null,
      });
    });
    toast(conflicts.length ? conflictMessage(conflicts) : '할 일을 시간표에 넣었어요.', conflicts.length ? 'warn' : 'info');
  }

  function placeTask(taskId) {
    setTab('table');
    openNewBlock({ taskId });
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
          <h1>1003 공부 플래너</h1>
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
            <button className="btn icon-only" data-tour="settings" onClick={() => setModal({ type: 'settings' })} aria-label="설정"><Icon name="gear" /></button>
          </div>
        ) : (
          headerButtons
        )}
      </header>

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
            slideDir={slide ? slide.dir : null}
          />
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
          onReinsert={(taskId) => openNewBlock({ taskId })}
        />
      )}
      {modal && modal.type === 'task' && (
        <TaskForm
          data={data}
          update={update}
          taskId={modal.taskId}
          today={today}
          toast={toast}
          onClose={closeModal}
          onPlace={placeTask}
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
          installPrompt={installPrompt}
          onInstalled={() => setInstallPrompt(null)}
          onTutorial={() => {
            setModal(null);
            setTab('table');
            setTour(true);
          }}
        />
      )}
      {modal && modal.type === 'ai' && (
        <AiModal data={data} update={update} today={today} nowSlot={nowSlot} toast={toast} onClose={closeModal} />
      )}

      {tour && (
        <Tutorial
          data={data}
          userId={userId}
          modalOpen={!!modal}
          isMobile={isMobile}
          onStep={(target) => {
            if (isMobile && (target === 'timetable' || target === 'week' || target === 'add')) setTab('table');
          }}
          onDone={() => {
            setTour(false);
            localStorage.setItem('sp:notifyAsked', '1');
            setNotifyBanner(false);
            if (!data.settings.tutorialDone) {
              update((d) => {
                d.settings.tutorialDone = true;
              });
            }
          }}
        />
      )}

      <div className={'toasts' + (modal ? ' at-top' : '')} aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={'toast ' + t.type + (t.action ? ' has-action' : '')}>
            {t.text}
            {t.action && (
              <button
                className="toast-btn"
                onClick={() => {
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
