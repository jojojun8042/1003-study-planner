// 할 일 목록에서 시간표로 끌고 있는 할 일 (끄는 동안 미리보기 색과 마감일 확인에 쓴다)
// carrying: '시간표에 추가하기' 버튼을 눌러 들고 가는 중
export const taskDrag = { taskId: null, carrying: false };

// 폰에서 손가락을 떼는 순간 창을 열면, 뒤이어 오는 "클릭"이 새로 열린 창 안의 버튼을 눌러 버린다.
// 그 클릭 한 번을 막는다.
export function swallowNextClick() {
  const stop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    window.removeEventListener('click', stop, true);
  };
  window.addEventListener('click', stop, true);
  setTimeout(() => window.removeEventListener('click', stop, true), 450);
}
