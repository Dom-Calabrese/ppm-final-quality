import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Only variables starting with VITE_ are ever sent to the browser.
// DATABASE_URL in .env is NOT prefixed, so Vite never includes it in the app.
export default defineConfig({
  plugins: [react()],
});
