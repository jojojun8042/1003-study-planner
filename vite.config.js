import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages는 https://아이디.github.io/저장소이름/ 아래에서 열리므로
// 배포할 때 BASE_PATH=/저장소이름/ 을 넘겨준다. (로컬 실행은 '/')
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
});
