// 사용: node --test src/lib/*.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { installGuide } from './install.js';

test('브라우저마다 맞는 설치 방법을 알려 준다', () => {
  const g = (ua, t) => installGuide(ua, t).join(' ');
  assert.match(g('Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile Safari/537.36 KAKAOTALK 11'), /다른 브라우저/);
  assert.match(g('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Version/19 Mobile Safari/604.1', 5), /홈 화면에 추가/);
  assert.match(g('Mozilla/5.0 (Macintosh; Intel Mac OS X) Version/19 Safari/605.1', 5), /홈 화면에 추가/);
  assert.match(g('Mozilla/5.0 (Macintosh; Intel Mac OS X) Version/19 Safari/605.1', 0), /Dock/);
  assert.match(g('Mozilla/5.0 (Windows NT 10.0) Gecko/20100101 Firefox/140'), /크롬이나 엣지/);
  assert.match(g('Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36'), /앱 설치/);
});
