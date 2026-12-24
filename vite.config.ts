import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: true,
    watch: { ignored: ['**/art_raw/**', '**/screenshots/**', '**/.chrome-test-profile-*/**'] },
  },
});
