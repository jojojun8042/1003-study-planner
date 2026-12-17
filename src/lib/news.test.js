// 사용: node --test src/lib/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { NEWS, shouldShowNews } from './news.js';
import { normalizeData } from './data.js';

test('새 소식은 쓰던 사람에게 한 번만 보인다', () => {
  const d = normalizeData({ settings: { tutorialDone: true } });
  assert.equal(shouldShowNews(d), true);
  d.settings.seenNews = NEWS.id;
  assert.equal(shouldShowNews(normalizeData(JSON.parse(JSON.stringify(d)))), false);
  d.settings.seenNews = '예전 소식';
  assert.equal(shouldShowNews(d), true);
});

test('처음 온 사람은 튜토리얼을 먼저 본다', () => {
  assert.equal(shouldShowNews(normalizeData(null)), false);
  assert.equal(shouldShowNews(null), false);
});
