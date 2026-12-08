import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    build: {
      // Два входа: основной интерфейс (index.html) и мобильное приложение сканера (scan.html)
      rollupOptions: {
        input: {
          main: resolve(import.meta.dirname, 'index.html'),
          scan: resolve(import.meta.dirname, 'scan.html'),
        },
      },
    },
    server: {
      port: 5173,
      // /api проксируется на backend, чтобы не думать про CORS
      proxy: {
        '/api': env.VITE_API_PROXY || 'http://localhost:8000',
      },
    },
  }
})
