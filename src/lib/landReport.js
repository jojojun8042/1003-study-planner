// 공부 땅따먹기(land.texaschess.kr)에 공부 시작과 끝을 알린다.
// 게임 서버는 이 알림을 받은 시각만 공부로 인정해서, 기록을 꾸며도 포인트가 생기지 않는다.
// 알림이 실패해도 플래너는 그대로 쓸 수 있고, 연결되면 다시 알린다.

const URL = 'https://texasland.pages.dev/api/study';

// send(on): 알리고 성공하면 true. 마지막 상태(on)가 서버에 닿을 때까지 retryMs마다 다시 보낸다.
export function createReporter(send, retryMs) {
  let wanted = null;
  let sent = null;
  let busy = false;
  let timer = null;
  let disposed = false;

  async function pump() {
    clearTimeout(timer);
    if (busy || disposed || wanted === sent) return;
    busy = true;
    const value = wanted;
    const ok = await send(value).catch(() => false);
    busy = false;
    if (ok) {
      sent = value;
      pump();
    } else if (!disposed) timer = setTimeout(pump, retryMs);
  }

  return {
    set(on) {
      if (wanted === null && !on) return;
      wanted = on;
      pump();
    },
    retry: pump,
    dispose() {
      disposed = true;
      clearTimeout(timer);
    },
  };
}

// getToken: 로그인한 사용자의 ID 토큰을 주는 함수
export async function sendStudyState(getToken, on) {
  const res = await fetch(URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${await getToken()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ on }),
    keepalive: true, // 끝내기를 누르고 바로 화면을 닫아도 보낸다
  });
  return res.ok;
}
