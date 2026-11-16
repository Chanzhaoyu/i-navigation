import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

// 开发时 Vite 占 4317，把 /api 和 /swagger 转给 Go。
// 生产构建直接输出到 Go embed 的目录，一个二进制就能同时提供页面和接口。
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
    outDir: '../internal/static/dist',
    emptyOutDir: true,
  },
})
