# 1003 공부 플래너

하루(오전 5시 시작)를 30분 단위 48칸으로 나누고, 월~일 주간 시간표에 블록을 넣어 공부 계획을 세우는 웹앱입니다.

## 주요 기능

- 주간 시간표 (월~일 × 05:00~다음날 05:00), 주 단위 이동
- 고정 일정(회색, 매주 반복)과 할 일 블록(과목 색)
- 과목 관리(순서, 색), 카테고리(숙제, 추가 공부, 기타 + 직접 추가)
- 드래그로 블록 만들기, 이동, 길이 조절. 겹치면 경고하고 나란히 표시
- 진행 상태(다 했음 / 조금 남음 / 못 했음), 마감일, 할 일 목록(D-day)
- 구글 로그인, 휴대폰과 컴퓨터 동기화
- 앱 설치(PWA), 푸시 알림(블록 시작 전, 마감 전날, 아침 요약)
- 처음 접속 시 튜토리얼
- AI 자동 스케줄(기록을 분석해 남은 할 일을 잘 해내는 시간대에 배치)

## 로컬에서 실행

```bash
npm install
npm run dev
```

`.env` 파일이 없으면 **로컬 모드**로 실행됩니다. 로그인 없이 이 브라우저에만 저장됩니다.

## 배포 순서 (전부 무료)

### 1. Supabase 프로젝트 만들기

1. https://supabase.com 에서 깃허브 계정으로 가입하고 새 프로젝트를 만듭니다. 지역은 Seoul을 고릅니다.
2. 왼쪽 메뉴 **SQL Editor**에서 `supabase/schema.sql` 내용을 붙여넣고 실행합니다.
3. **Project Settings > API**에서 `Project URL`과 `anon public` 키를 복사해 둡니다.

### 2. 구글 로그인 켜기

1. https://console.cloud.google.com 에서 프로젝트를 만들고 **API 및 서비스 > OAuth 동의 화면**을 설정합니다(외부, 앱 이름 입력).
2. **사용자 인증 정보 > OAuth 클라이언트 ID 만들기 > 웹 애플리케이션**을 고릅니다.
3. 승인된 리디렉션 URI에 `https://<프로젝트ID>.supabase.co/auth/v1/callback`을 넣습니다.
4. 만들어진 클라이언트 ID와 보안 비밀번호를 Supabase **Authentication > Providers > Google**에 넣고 켭니다.
5. Supabase **Authentication > URL Configuration**의 Site URL에 배포 주소(예: `https://1003-study-planner.vercel.app`)를 넣고, Redirect URLs에 같은 주소와 `http://localhost:5173`을 추가합니다.

### 3. 알림용 키 만들기

```bash
npx web-push generate-vapid-keys
```

공개 키(Public Key)와 비공개 키(Private Key)가 나옵니다.

### 4. 알림 서버 함수 올리기

```bash
npx supabase login
npx supabase link --project-ref <프로젝트ID>
npx supabase secrets set VAPID_PUBLIC_KEY=<공개 키> VAPID_PRIVATE_KEY=<비공개 키> VAPID_SUBJECT=mailto:<내 이메일> CRON_SECRET=<아무 긴 문자열>
npx supabase functions deploy send-notifications --no-verify-jwt
```

그다음 `supabase/cron.sql`의 `<PROJECT_REF>`, `<CRON_SECRET>`을 바꿔서 SQL Editor에서 실행하면 5분마다 알림을 확인합니다.

### 5. Vercel에 배포

1. https://vercel.com 에서 깃허브 계정으로 가입하고 `1003-study-planner` 저장소를 Import 합니다.
2. Environment Variables에 다음을 넣습니다.
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_VAPID_PUBLIC_KEY`
3. Deploy를 누릅니다. 이후 깃허브에 푸시할 때마다 자동으로 다시 배포됩니다.

## 휴대폰에서 알림 받기

- **안드로이드**: 크롬으로 접속, 설정에서 알림 켜기. 메뉴의 "앱 설치"로 설치하면 더 편합니다.
- **아이폰**: Safari로 접속 → 공유 버튼 → "홈 화면에 추가" → 홈 화면 아이콘으로 실행 → 설정에서 알림 켜기 (iOS 16.4 이상).

## 무료 플랜 참고

- Supabase 무료 프로젝트는 일주일 동안 접속이 없으면 일시 정지됩니다. 대시보드에서 다시 켜면 됩니다.

## 폴더 구조

```
src/
  App.jsx                 화면 전체, 주 이동, 모바일 탭
  components/             시간표, 입력창, 할 일 목록, 과목 관리, 설정, AI, 튜토리얼
  lib/                    저장, 알림, 겹침 계산, AI 분석
supabase/
  schema.sql              데이터베이스 테이블
  cron.sql                5분마다 알림 함수 실행
  functions/_shared/      시간·알림 계산 (앱과 서버가 함께 씀)
  functions/send-notifications/  푸시 알림 서버 함수
public/sw.js              서비스 워커 (오프라인, 푸시)
```
