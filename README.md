# 텍사스 플래너

하루(오전 5시 시작)를 30분 단위 48칸으로 나누고, 월~일 주간 시간표에 블록을 넣어 공부 계획을 세우는 웹앱입니다.

사이트 주소: https://planner.texaschess.kr/

## 주요 기능

- 주간 시간표 (월~일 × 05:00~다음날 05:00), 주 단위 이동
- 고정 일정(회색, 매주 반복)과 할 일 블록(과목 색)
- 과목 관리(순서, 색), 카테고리(숙제, 추가 공부, 기타 + 직접 추가)
- 드래그로 블록 만들기, 이동, 길이 조절. 겹치면 경고하고 나란히 표시
- 진행 상태(0~100% 바: 못 했음 / 조금 남음 / 다 했음), 마감일, 할 일 목록(D-day)
- 공부 타이머 한도: 하루(오전 5시 기준) 16시간, 연속 8시간까지만 기록 (10분 이상 쉬면 연속이 끊김)
- 텍사스 랜드(land.texaschess.kr) 연동: 타이머를 시작하고 멈출 때 게임 서버에 알림 (`src/lib/landReport.js`)
- 구글 로그인, 휴대폰과 컴퓨터 동기화 (Firebase)
- 앱 설치(PWA), 푸시 알림(블록 시작 전, 마감 전날, 아침 요약)
- 처음 접속 시 튜토리얼
- AI 자동 스케줄(기록을 분석해 남은 할 일을 잘 해내는 시간대에 배치)

## 사이트 공개 (GitHub Pages)

저장소 **Settings > Pages > Build and deployment > Source**를 **GitHub Actions**로 바꿉니다.
이후 `main`에 푸시할 때마다 `.github/workflows/deploy.yml`이 자동으로 빌드해서 올립니다.

`src/firebase-config.js`가 비어 있으면 **로컬 모드**(로그인 없이 그 브라우저에만 저장)로 동작합니다.

## Firebase 연결 (전부 무료 Spark 요금제)

1. https://console.firebase.google.com 에서 프로젝트를 만듭니다. (Google 애널리틱스는 꺼도 됩니다)
2. **프로젝트 설정 > 일반 > 내 앱**에서 웹 앱(`</>`)을 추가하고, 나오는 `firebaseConfig` 값을 `src/firebase-config.js`에 넣습니다.
3. **Authentication > 시작하기 > 로그인 방법**에서 **Google**을 사용 설정합니다.
4. **Authentication > 설정 > 승인된 도메인**에 `jojojun8042.github.io`를 추가합니다.
5. **Firestore Database > 데이터베이스 만들기** (위치: `asia-northeast3 (서울)`, 프로덕션 모드)
   그다음 **규칙** 탭에 `firestore.rules` 내용을 붙여넣고 게시합니다.
6. **프로젝트 설정 > 클라우드 메시징 > 웹 구성 > 웹 푸시 인증서 > 키 쌍 생성**을 누르고, 그 키를 `src/firebase-config.js`의 `vapidKey`에 넣습니다.

## 알림 보내기 (GitHub Actions, 무료)

정해진 시간에 알림을 보내려면 서버가 주기적으로 실행돼야 합니다. Firebase의 예약 함수는 유료(Blaze) 요금제가 필요해서,
대신 GitHub Actions가 5분마다 `notifier/send.mjs`를 실행합니다.

1. Firebase **프로젝트 설정 > 서비스 계정 > 새 비공개 키 생성**을 눌러 JSON 파일을 받습니다.
2. 깃허브 저장소 **Settings > Secrets and variables > Actions > New repository secret**
   - Name: `FIREBASE_SERVICE_ACCOUNT`
   - Secret: 받은 JSON 파일 내용 전체
3. **Actions** 탭에서 "알림 보내기"가 5분마다 실행되는지 확인합니다.

참고
- GitHub가 예약 실행을 자주 건너뛰어서 실제로는 하루에 한두 번만 돌기도 합니다. 그래서 같은 일을 하는 `notifier/worker.js`를 Cloudflare에서 2분마다 돌립니다.
  배포는 texasland 저장소의 Actions > **플래너 알림 서버 배포**에서 합니다 (그 저장소에 `FIREBASE_SERVICE_ACCOUNT` 시크릿 필요). 둘이 같이 돌아도 알림은 한 번만 갑니다.
- 공개 저장소에 60일 동안 아무 활동(커밋)이 없으면 GitHub가 예약 실행을 멈춥니다. Actions 탭에서 다시 켜면 됩니다.
- 서비스 계정 JSON은 비밀 키입니다. 코드나 채팅에 올리지 말고 Secrets에만 넣습니다.

## 휴대폰에서 알림 받기

- **안드로이드**: 크롬으로 접속, 설정에서 알림 켜기. 메뉴의 "앱 설치"로 설치하면 더 편합니다.
- **아이폰**: Safari로 접속 → 공유 버튼 → "홈 화면에 추가" → 홈 화면 아이콘으로 실행 → 설정에서 알림 켜기 (iOS 16.4 이상).

## 로컬에서 실행

```bash
npm install
npm run dev
```

## 폴더 구조

```
src/
  App.jsx                 화면 전체, 주 이동, 모바일 탭
  firebase-config.js      Firebase 연결 정보
  components/             시간표, 입력창, 할 일 목록, 과목 관리, 설정, AI, 튜토리얼
  lib/                    저장(Firestore), 알림(FCM), 겹침 계산, AI 분석
  shared/schedule.js      시간·알림 계산 (앱과 알림 스크립트가 함께 씀)
notifier/send.mjs         5분마다 알림을 보내는 스크립트
firestore.rules           Firestore 보안 규칙
public/sw.js              서비스 워커 (오프라인, 푸시)
.github/workflows/        자동 배포, 알림 예약 실행
```
