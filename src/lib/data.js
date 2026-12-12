import {
  wallNow,
  plannerDateOfWall,
  slotPositionOfWall,
  weekStartOf,
  addDays,
  weekdayIndex,
  DAY_NAMES,
} from '../../supabase/functions/_shared/schedule.js';

export * from '../../supabase/functions/_shared/schedule.js';

export const FIXED_COLOR = '#9aa0a6';
export const NO_SUBJECT_COLOR = '#4f6d8a';

export const PALETTE = [
  '#3b6fd8', '#e0533d', '#2f9e6b', '#e39b1b', '#8a55d6', '#d6458f',
  '#1f9fb5', '#6b8e23', '#c4633a', '#4a5bd4', '#b8862b', '#5f6b7a',
];

export const STATUS = {
  done: { label: '다 했음' },
  partial: { label: '조금 남음' },
  missed: { label: '못 했음' },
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
    settings: {
      tutorialDone: false,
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
  d.settings.timezone = localTimeZone();
  return d;
}

export function nowWall() {
  return wallNow(localTimeZone());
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
  return `${name}${particle} 시간이 겹친다. 겹친 블록은 나란히 표시된다.`;
}

export function subjectColor(data, subjectId) {
  const s = data.subjects.find((x) => x.id === subjectId);
  return s ? s.color : NO_SUBJECT_COLOR;
}
