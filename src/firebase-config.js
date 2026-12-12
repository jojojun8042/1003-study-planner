// Firebase 연결 정보
// Firebase 콘솔 > 프로젝트 설정 > 일반 > 내 앱 > 웹 앱의 "SDK 설정 및 구성"에 나오는 값을 넣는다.
// 이 값들은 웹사이트에 공개되어도 괜찮은 값이다. (데이터는 firestore.rules 보안 규칙으로 보호된다)
// 비워 두면 로컬 모드(이 브라우저에만 저장)로 동작한다.
export const firebaseConfig = {
  apiKey: 'AIzaSyCKFP7u81U99wEBpuaPlTKVwafmOUcP4LE',
  authDomain: 'study-planner-57356.firebaseapp.com',
  projectId: 'study-planner-57356',
  storageBucket: 'study-planner-57356.firebasestorage.app',
  messagingSenderId: '455124768262',
  appId: '1:455124768262:web:d7e3728b5c6da623c3d587',
};

// Firebase 콘솔 > 프로젝트 설정 > 클라우드 메시징 > 웹 구성 > 웹 푸시 인증서의 "키 쌍" 값
export const vapidKey = 'BEmT2sEvDC4VsMIy-S4R-P-CPmf4ZXSxRMQ_p720N8u96S8algLYXOZ0v8Ue9KPdmqciuX_qHc7cICe6XFHCyfc';
