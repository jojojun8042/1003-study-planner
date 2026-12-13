import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages는 https://아이디.github.io/저장소이름/ 아래에서 열리므로
// 배포할 때 BASE_PATH=/저장소이름/ 을 넘겨준다. (로컬 실행은 '/')
//
// 배포할 때마다 버전 값을 새로 만들어 version.json 으로 내보낸다.
// 열려 있는 사이트/앱은 이 파일을 가끔 확인해서 버전이 바뀌면 알아서 새로고침한다.
const version = (process.env.GITHUB_SHA || '').slice(0, 7) || `local-${Date.now()}`;

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    {
      name: 'app-version',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) });
      },
    },
  ],
});
