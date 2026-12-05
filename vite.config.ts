import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Port tetap supaya cocok dengan devUrl di tauri.conf.json
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, host: '127.0.0.1' },
  build: { target: 'chrome110', chunkSizeWarningLimit: 1500 },
  test: { environment: 'node' },
});
