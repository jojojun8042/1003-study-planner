import { useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { Field, Check } from './Fields.jsx';
import { NOTIFY_OPTIONS, normalizeData } from '../lib/data.js';
import { Select, ClockField } from './Pickers.jsx';
import {
  enableNotifications,
  disableNotifications,
  permission,
  isIOS,
  isStandalone,
  notificationSupported,
  showNotification,
  serverPushActive,
  notificationsOn,
  unregisterPush,
} from '../lib/push.js';
import { GoogleAuthProvider, deleteUser, reauthenticateWithPopup, signOut } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocs, query, where } from 'firebase/firestore';
import { auth, db, isCloud } from '../lib/firebase.js';
import { deleteAccount, deletionMessage } from '../lib/account.js';
import LegalLinks from './LegalLinks.jsx';

export default function Settings({ data, update, userId, email, onClose, toast, onTutorial, installPrompt, onInstalled }) {
  const n = data.settings.notify;
  const [perm, setPerm] = useState(permission());
  const [on, setOn] = useState(notificationsOn());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [leaving, setLeaving] = useState(''); // '' | 'ask' | 'busy'
  const [leaveError, setLeaveError] = useState('');
  const fileRef = useRef(null);
  const ios = isIOS();
  const standalone = isStandalone();

  const ac = data.settings.academy || {};
  const setAcademy = (p) =>
    update((d) => {
      d.settings.academy = { ...d.settings.academy, ...p };
    });
  const academyCount = data.fixedBlocks.filter((f) => f.type === 'academy').length;

  const setNotify = (p) =>
    update((d) => {
      d.settings.notify = { ...d.settings.notify, ...p };
    });

  async function turnOn() {
    setBusy(true);
    const r = await enableNotifications(userId);
    setBusy(false);
    setPerm(permission());
    setOn(notificationsOn());
    setMsg(r.message);
  }

  async function turnOff() {
    setOn(false);
    setMsg('이 기기의 알림을 껐어요. 다시 켤 때까지 알림이 오지 않아요.');
    await disableNotifications();
  }

  // 로그아웃한 기기로 이전 계정의 알림이 오지 않게 등록부터 지운다 (인터넷이 느리면 3초만 기다린다)
  async function logout() {
    setBusy(true);
    await Promise.race([unregisterPush(), new Promise((r) => setTimeout(r, 3000))]);
    await signOut(auth);
  }

  async function leave() {
    setLeaving('busy');
    setLeaveError('');
    try {
      await deleteAccount({
        auth,
        db,
        A: { GoogleAuthProvider, deleteUser, reauthenticateWithPopup },
        F: { collection, deleteDoc, doc, getDocs, query, where },
      });
    } catch (e) {
      setLeaving('ask');
      setLeaveError(deletionMessage(e.code));
    }
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `study-planner-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = normalizeData(JSON.parse(reader.result));
        update((d) => {
          Object.assign(d, parsed);
        });
        toast('데이터를 가져왔어요.');
      } catch {
        toast('파일을 읽지 못했어요. 이 사이트에서 내보낸 파일인지 확인해 주세요.', 'warn');
      }
    };
    reader.readAsText(file);
  }

  async function install() {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    onInstalled();
  }

  return (
    <Modal title="설정" onClose={onClose} wide>
      <section className="set-sec">
        <h3>알림</h3>
        {!notificationSupported() ? (
          <p className="muted">이 브라우저는 알림을 지원하지 않아요.</p>
        ) : ios && !standalone ? (
          <div className="notice block">
            아이폰은 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요.
            <ol>
              <li>Safari에서 이 사이트를 열어요.</li>
              <li>아래쪽 공유 버튼을 눌러요.</li>
              <li>"홈 화면에 추가"를 눌러요.</li>
              <li>홈 화면에 생긴 아이콘으로 접속해서 여기서 알림을 켜요.</li>
            </ol>
          </div>
        ) : (
          <div className="set-row">
            <span>
              현재 상태:{' '}
              {on
                ? serverPushActive()
                  ? '켜짐 (사이트를 닫아도 알림이 와요)'
                  : '켜짐 (사이트가 열려 있을 때만)'
                : perm === 'denied'
                  ? '차단됨 (브라우저 설정에서 허용해 주세요)'
                  : '꺼짐'}
            </span>
            <div className="row-btns">
              <button className="btn primary" disabled={busy} onClick={turnOn}>
                {on ? '알림 다시 등록' : '알림 켜기'}
              </button>
              {on && (
                <>
                  <button className="btn" onClick={() => showNotification('알림 테스트', '알림이 잘 와요.', 'test')}>
                    테스트 알림
                  </button>
                  <button className="btn" onClick={turnOff}>이 기기 알림 끄기</button>
                </>
              )}
            </div>
          </div>
        )}
        {msg && <p className="notice">{msg}</p>}

        <Check checked={n.blocks !== false} onChange={(v) => setNotify({ blocks: v })}>블록 시작 전 알림</Check>
        <Field label="새 블록의 기본 알림 시간">
          <Select
            title="새 블록의 기본 알림 시간"
            value={n.defaultBefore == null ? '' : String(n.defaultBefore)}
            onChange={(v) => setNotify({ defaultBefore: v === '' ? null : Number(v) })}
            options={NOTIFY_OPTIONS}
          />
        </Field>
        <div className="row2">
          <div>
            <Check checked={n.deadline !== false} onChange={(v) => setNotify({ deadline: v })}>마감 전날 알림</Check>
            <ClockField label="마감 전날 알림 시각" value={n.deadlineTime} onChange={(v) => setNotify({ deadlineTime: v })} />
          </div>
          <div>
            <Check checked={n.morning !== false} onChange={(v) => setNotify({ morning: v })}>아침 요약 알림</Check>
            <ClockField label="아침 요약 알림 시각" value={n.morningTime} onChange={(v) => setNotify({ morningTime: v })} />
          </div>
        </div>
      </section>

      <section className="set-sec">
        <h3>공부 타이머</h3>
        <Field label="쉬는 시간" hint="쉬기를 누르고 이 시간이 지나면 다시 시작하라고 알려 드려요.">
          <Select
            title="쉬는 시간"
            value={String((data.settings.timer && data.settings.timer.breakMin) || 10)}
            onChange={(v) =>
              update((d) => {
                d.settings.timer = { ...d.settings.timer, breakMin: Number(v) };
              })
            }
            options={[5, 10, 15, 20, 30].map((m) => ({ value: String(m), label: `${m}분` }))}
          />
        </Field>
      </section>

      <section className="set-sec">
        <h3>학원 할 일</h3>
        <p className="muted small">
          고정 일정의 종류를 학원으로 정하면, 수업이 끝날 때 "미적 3회-복습"처럼 회차가 붙은 할 일을 만들어요. 회차는 수업마다 자동으로 올라가고, 고정 일정을 눌러 직접 바꿀 수도 있어요. 할 일 목록에만 넣고 시간표에는 넣지 않아요.
          {academyCount === 0 ? ' 지금은 학원으로 정한 고정 일정이 없어요.' : ` 지금 학원 일정 ${academyCount}개가 있어요.`}
        </p>
        <Check checked={!!ac.auto} onChange={(v) => setAcademy({ auto: v })}>묻지 않고 자동으로 추가하기</Check>
        <p className="muted small">{ac.auto ? '자동으로 추가할 할 일' : '물어볼 때 미리 골라 둘 할 일'}</p>
        <Check checked={!!ac.review} onChange={(v) => setAcademy({ review: v })}>배운 내용 복습</Check>
        <Check checked={!!ac.homework} onChange={(v) => setAcademy({ homework: v })}>숙제</Check>
        <Check checked={!!ac.extra} onChange={(v) => setAcademy({ extra: v })}>추가 공부</Check>
        {ac.auto && !ac.review && !ac.homework && !ac.extra && (
          <p className="warn-text small">하나도 고르지 않으면 자동으로 추가되는 할 일이 없어요.</p>
        )}
      </section>

      <section className="set-sec">
        <h3>앱으로 설치</h3>
        {standalone ? (
          <p className="muted">이미 앱으로 실행 중이에요.</p>
        ) : installPrompt ? (
          <button className="btn primary" onClick={install}>이 기기에 앱으로 설치</button>
        ) : ios ? (
          <p className="muted">Safari의 공유 버튼에서 "홈 화면에 추가"를 누르면 앱처럼 쓸 수 있어요.</p>
        ) : (
          <p className="muted">브라우저 메뉴의 "앱 설치" 또는 "홈 화면에 추가"를 누르면 앱처럼 쓸 수 있어요.</p>
        )}
      </section>

      <section className="set-sec">
        <h3>도움말</h3>
        <button className="btn" onClick={onTutorial}>튜토리얼 다시 보기</button>
      </section>

      <section className="set-sec">
        <h3>데이터</h3>
        <div className="row-btns">
          <button className="btn" onClick={exportData}>파일로 내보내기</button>
          <button className="btn" onClick={() => fileRef.current.click()}>파일에서 가져오기</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => e.target.files[0] && importData(e.target.files[0])}
          />
        </div>
      </section>

      <section className="set-sec">
        <h3>계정</h3>
        {isCloud ? (
          <>
            <div className="set-row">
              <span>{email} 계정으로 로그인했어요.</span>
              <button className="btn" disabled={busy} onClick={logout}>로그아웃</button>
            </div>
            {!leaving ? (
              <div className="set-row">
                <span className="muted">더 이상 쓰지 않으면 계정을 삭제할 수 있어요.</span>
                <button className="btn danger-text" onClick={() => setLeaving('ask')}>계정 삭제</button>
              </div>
            ) : (
              <div className="notice leave" role="alertdialog" aria-label="계정 삭제">
                <p><b>정말 계정을 삭제할까요?</b></p>
                <p>공부 계획, 타이머 기록, 알림 정보와 로그인 계정이 지워져요. 같은 계정을 쓰는 <b>텍사스 랜드의 땅과 포인트, 랭킹 기록도 함께 지워져요.</b> 지운 뒤에는 되돌릴 수 없어요.</p>
                <p>본인 확인을 위해 구글 로그인 창이 한 번 열려요.</p>
                {leaveError && <p className="error">{leaveError}</p>}
                <div className="row-btns">
                  <button className="btn" disabled={leaving === 'busy'} onClick={() => setLeaving('')}>취소</button>
                  <button className="btn danger" disabled={leaving === 'busy'} onClick={leave}>{leaving === 'busy' ? '삭제하는 중이에요' : '계정 삭제하기'}</button>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="muted">
            로컬 모드로 실행 중이에요. 데이터가 이 브라우저에만 저장돼요. Firebase를 연결하면 구글 로그인과 기기 간 동기화가 켜져요.
          </p>
        )}
      </section>

      <section className="set-sec">
        <h3>다른 사이트</h3>
        <p className="muted small" style={{ margin: 0 }}>
          <a href="https://jojojun.texaschess.kr/">만든 사람 jojojun</a> · <a href="https://texaschess.kr/">Texas Chess</a> ·{' '}
          <a href="https://voca.texaschess.kr/">Texas Voca</a> · <a href="https://land.texaschess.kr/">Texas Land</a>
        </p>
      </section>

      <section className="set-sec">
        <h3>약관과 정책</h3>
        <p className="muted small" style={{ margin: 0 }}><LegalLinks /></p>
      </section>
    </Modal>
  );
}
