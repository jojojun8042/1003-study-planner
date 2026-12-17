// 새 소식: 사이트에 들어왔을 때 한 번만 보여 준다. 다른 소식을 올릴 때는 NEWS를 새 id로 바꾼다.
// 본 소식의 id는 settings.seenNews에 남아서 다른 기기에서도 다시 뜨지 않는다.
export const NEWS = {
  id: '2026-12-17-fixed-study',
  title: '고정 일정에 "공부"가 생겼어요',
  points: [
    '고정 일정의 종류에 공부가 새로 생겼어요. 매주 같은 시간에 하는 자습이나 독서실을 공부로 만들어 보세요.',
    '공부 종류의 고정 일정은 할 일처럼 타이머로 잴 수 있어요. 일정을 누르면 맨 위에 공부 시작 버튼이 나와요.',
    '잰 시간은 통계에 남고, 텍사스 랜드의 포인트로도 들어가요.',
    '이미 만들어 둔 일정은 눌러서 종류를 공부로 바꾸면 돼요.',
  ],
};

export function shouldShowNews(data) {
  return !!data && !!data.settings.tutorialDone && data.settings.seenNews !== NEWS.id;
}
