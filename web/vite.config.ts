import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

// 开发时 Vite 占 4317，把 /api 和 /swagger 转给 Go。
// 构建只写 web/dist（git 忽略）：make build 会把它拷进 embed 目录，分离部署时 nginx 直接托管。
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 4317,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8791', changeOrigin: true },
      '/swagger': { target: 'http://127.0.0.1:8791', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
})
