import { useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { Field, Check } from './Fields.jsx';
import { NOTIFY_OPTIONS, normalizeData } from '../lib/data.js';
import {
  enableNotifications,
  disableNotifications,
  permission,
  isIOS,
  isStandalone,
  notificationSupported,
  showNotification,
  serverPushActive,
} from '../lib/push.js';
import { signOut } from 'firebase/auth';
import { auth, isCloud } from '../lib/firebase.js';

export default function Settings({ data, update, userId, email, onClose, toast, onTutorial, installPrompt, onInstalled }) {
  const n = data.settings.notify;
  const [perm, setPerm] = useState(permission());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef(null);
  const ios = isIOS();
  const standalone = isStandalone();

  const setNotify = (p) =>
    update((d) => {
      d.settings.notify = { ...d.settings.notify, ...p };
    });

  async function turnOn() {
    setBusy(true);
    const r = await enableNotifications(userId);
    setBusy(false);
    setPerm(permission());
    setMsg(r.message);
  }

  async function turnOff() {
    await disableNotifications();
    setMsg('이 기기의 서버 알림 등록을 해제했어요. 브라우저 권한은 브라우저 설정에서 끌 수 있어요.');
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
              {perm === 'granted'
                ? serverPushActive()
                  ? '켜짐 (사이트를 닫아도 알림이 와요)'
                  : '켜짐 (사이트가 열려 있을 때만)'
                : perm === 'denied'
                  ? '차단됨 (브라우저 설정에서 허용해 주세요)'
                  : '꺼짐'}
            </span>
            <div className="row-btns">
              <button className="btn primary" disabled={busy} onClick={turnOn}>
                {perm === 'granted' ? '알림 다시 등록' : '알림 켜기'}
              </button>
              {perm === 'granted' && (
                <>
                  <button className="btn" onClick={() => showNotification('알림 테스트', '알림이 잘 와요.', 'test')}>
                    테스트 알림
                  </button>
                  {serverPushActive() && <button className="btn" onClick={turnOff}>이 기기 알림 해제</button>}
                </>
              )}
            </div>
          </div>
        )}
        {msg && <p className="notice">{msg}</p>}

        <Check checked={n.blocks !== false} onChange={(v) => setNotify({ blocks: v })}>블록 시작 전 알림</Check>
        <Field label="새 블록의 기본 알림 시간">
          <select
            value={n.defaultBefore == null ? '' : String(n.defaultBefore)}
            onChange={(e) => setNotify({ defaultBefore: e.target.value === '' ? null : Number(e.target.value) })}
          >
            {NOTIFY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </Field>
        <div className="row2">
          <div>
            <Check checked={n.deadline !== false} onChange={(v) => setNotify({ deadline: v })}>마감 전날 알림</Check>
            <input type="time" value={n.deadlineTime} onChange={(e) => setNotify({ deadlineTime: e.target.value })} aria-label="마감 전날 알림 시각" />
          </div>
          <div>
            <Check checked={n.morning !== false} onChange={(v) => setNotify({ morning: v })}>아침 요약 알림</Check>
            <input type="time" value={n.morningTime} onChange={(e) => setNotify({ morningTime: e.target.value })} aria-label="아침 요약 알림 시각" />
          </div>
        </div>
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
          <div className="set-row">
            <span>{email} 계정으로 로그인했어요.</span>
            <button className="btn" onClick={() => signOut(auth)}>로그아웃</button>
          </div>
        ) : (
          <p className="muted">
            로컬 모드로 실행 중이에요. 데이터가 이 브라우저에만 저장돼요. Firebase를 연결하면 구글 로그인과 기기 간 동기화가 켜져요.
          </p>
        )}
      </section>
    </Modal>
  );
}
