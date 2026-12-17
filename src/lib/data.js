import {
  wallNow,
  plannerDateOfWall,
  slotPositionOfWall,
  weekStartOf,
  addDays,
  weekdayIndex,
  DAY_NAMES,
} from '../shared/schedule.js';

export * from '../shared/schedule.js';

export const FIXED_COLOR = '#9aa0a6';

// 고정 일정 종류
export const FIXED_TYPES = [
  { value: 'school', label: '학교' },
  { value: 'academy', label: '학원' },
  { value: 'study', label: '공부' },
  { value: 'etc', label: '그 외' },
];
export const NO_SUBJECT_COLOR = '#4f6d8a';

// 과목 색: 무지개 순서 12가지 색 x 진한 색부터 연한 색까지 10단계
export const COLOR_FAMILIES = [
  { name: '빨강', shades: ['#621d1c', '#832323', '#a32c2d', '#c1403e', '#d95b56', '#e97871', '#f5968f', '#fdb5af', '#fed2cd', '#fee9e6'] },
  { name: '주황', shades: ['#5c2501', '#783302', '#954103', '#b65100', '#d4651c', '#e3814a', '#f09d72', '#f9ba9a', '#fed4bf', '#feeae0'] },
  { name: '귤', shades: ['#5e3900', '#774a03', '#955e02', '#b47305', '#d08506', '#eb9708', '#f3ae58', '#fcc687', '#fedbb3', '#ffedd9'] },
  { name: '노랑', shades: ['#5f4f01', '#796505', '#947b01', '#b09308', '#cdac00', '#e2be0a', '#eed059', '#f6df88', '#fbebb2', '#fdf6d8'] },
  { name: '연두', shades: ['#334b02', '#426003', '#547a02', '#679402', '#79ab1a', '#8fbf44', '#a5ce6f', '#bede97', '#d5eabc', '#e9f5dc'] },
  { name: '초록', shades: ['#02441f', '#045a2c', '#037138', '#048a45', '#16a356', '#4fb772', '#79c990', '#a1dbaf', '#c4e9cc', '#e0f5e5'] },
  { name: '청록', shades: ['#02423a', '#04574d', '#046d61', '#028577', '#069f8e', '#0cb7a4', '#4cccba', '#89ddcf', '#b7ebe1', '#daf6f0'] },
  { name: '하늘', shades: ['#013e51', '#045269', '#076783', '#017fa1', '#0897be', '#05aedc', '#54c3eb', '#8cd7f4', '#b8e7fa', '#daf3fe'] },
  { name: '파랑', shades: ['#12366a', '#14488f', '#1a5ab3', '#2c70d1', '#4688e8', '#659ff4', '#86b6fd', '#abcdfe', '#cbe0fe', '#e5efff'] },
  { name: '남색', shades: ['#2a316b', '#38408f', '#4750b3', '#5a65d1', '#6f7de8', '#8696f5', '#9faefd', '#bbc7ff', '#d4dcfe', '#eaeefe'] },
  { name: '보라', shades: ['#422862', '#583484', '#6f41a5', '#8655c2', '#9c6ed8', '#af88e6', '#c2a2f1', '#d5bef9', '#e4d6fd', '#f2eaff'] },
  { name: '분홍', shades: ['#5c1d3f', '#7a2454', '#992d6a', '#b54080', '#cd5a97', '#de77ab', '#ec95be', '#f6b4d2', '#fcd0e3', '#fee7f1'] },
];

// 각 색의 기본 단계 (진한 쪽에서 5번째)
export const BASE_SHADE = 4;
export const PALETTE = COLOR_FAMILIES.map((f) => f.shades[BASE_SHADE]);

export function defaultSubjectColor(index) {
  return PALETTE[index % PALETTE.length];
}

export const STATUS = {
  done: { label: '다 했음', color: '#22a06b' },
  partial: { label: '조금 남음', color: '#e8b10c' },
  missed: { label: '못 했음', color: '#e5484d' },
};

export const NOTIFY_OPTIONS = [
  { value: '', label: '알림 없음' },
  { value: '0', label: '시작할 때' },
  { value: '5', label: '5분 전' },
  { value: '10', label: '10분 전' },
  { value: '15', label: '15분 전' },
  { value: '30', label: '30분 전' },
  { value: '60', label: '1시간 전' },
];

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function localTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Seoul';
  } catch {
    return 'Asia/Seoul';
  }
}

export function defaultData() {
  return {
    version: 1,
    subjects: [],
    categories: [
      { id: 'cat-homework', name: '숙제' },
      { id: 'cat-extra', name: '추가 공부' },
      { id: 'cat-etc', name: '기타' },
    ],
    fixedBlocks: [],
    tasks: [],
    blocks: [],
    academyDone: {},
    timer: null,
    timeLogs: [],
    settings: {
      tutorialDone: false,
      seenNews: '', // 마지막으로 본 새 소식 (news.js)
      lastCarryCheck: '',
      academy: { auto: false, review: true, homework: true, extra: false },
      timer: { breakMin: 10 },
      timezone: localTimeZone(),
      aiDefault: true,
      notify: {
        blocks: true,
        defaultBefore: 10,
        deadline: true,
        deadlineTime: '21:00',
        morning: true,
        morningTime: '07:00',
      },
    },
  };
}

// 저장된 데이터에 빠진 필드가 있으면 기본값으로 채운다
export function normalizeData(raw) {
  const base = defaultData();
  if (!raw || typeof raw !== 'object') return base;
  const d = { ...base, ...raw };
  for (const k of ['subjects', 'categories', 'fixedBlocks', 'tasks', 'blocks']) {
    if (!Array.isArray(d[k])) d[k] = base[k];
  }
  d.settings = { ...base.settings, ...(raw.settings || {}) };
  d.settings.notify = { ...base.settings.notify, ...((raw.settings && raw.settings.notify) || {}) };
  d.settings.academy = { ...base.settings.academy, ...((raw.settings && raw.settings.academy) || {}) };
  if (!d.academyDone || typeof d.academyDone !== 'object' || Array.isArray(d.academyDone)) d.academyDone = {};
  if (!Array.isArray(d.timeLogs)) d.timeLogs = [];
  if (!d.timer || typeof d.timer !== 'object' || !Array.isArray(d.timer.segs)) d.timer = null;
  d.settings.timer = { ...base.settings.timer, ...((raw.settings && raw.settings.timer) || {}) };
  d.settings.timezone = localTimeZone();
  return d;
}

export function nowWall() {
  return wallNow(localTimeZone());
}

// ms 시각 → 플래너 날짜 (05:00 이전은 전날)
export function plannerDate(date = new Date()) {
  return plannerDateOfWall(wallNow(localTimeZone(), date));
}

// ms 시각 → 플래너 날짜의 몇 번째 칸인지 (소수 포함)
export function slotPositionAt(date = new Date()) {
  return slotPositionOfWall(wallNow(localTimeZone(), date));
}

export function todayKey() {
  return plannerDateOfWall(nowWall());
}

export function nowSlotPosition() {
  return slotPositionOfWall(nowWall());
}

export function thisWeekStart() {
  return weekStartOf(todayKey());
}

export function weekDays(weekStart) {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function formatDate(key, withDay = true) {
  const [, m, d] = key.split('-').map(Number);
  return withDay ? `${m}/${d}(${DAY_NAMES[weekdayIndex(key)]})` : `${m}/${d}`;
}

export function textColorFor(hex) {
  const h = (hex || '#888888').replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#1d1f23' : '#ffffff';
}

// 받침 여부에 따라 조사를 고른다. josa('수학', '와', '과') → '수학과'
export function josa(word, withoutFinal, withFinal) {
  const ch = (word || '').trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return word + withoutFinal;
  return word + (code % 28 ? withFinal : withoutFinal);
}

export function conflictMessage(titles) {
  if (!titles.length) return '';
  const first = `'${titles[0]}'`;
  const name = titles.length > 1 ? `${first} 외 ${titles.length - 1}개` : first;
  const base = titles.length > 1 ? `${first} 외 ${titles.length - 1}개` : titles[0];
  const particle = josa(base, '와', '과').slice(base.length);
  return `${name}${particle} 시간이 겹쳐요. 겹친 블록은 나란히 표시돼요.`;
}

export function subjectColor(data, subjectId) {
  const s = data.subjects.find((x) => x.id === subjectId);
  return s ? s.color : NO_SUBJECT_COLOR;
}

// 고정 일정의 표시 색: 직접 고른 색 > 학원이나 공부면 그 과목 색 > 없음(회색)
export function fixedColor(data, fb) {
  if (!fb) return '';
  if (fb.color) return fb.color;
  if (['academy', 'study'].includes(fb.type) && fb.subjectId) {
    const s = (data.subjects || []).find((x) => x.id === fb.subjectId);
    if (s) return s.color;
  }
  return '';
}
