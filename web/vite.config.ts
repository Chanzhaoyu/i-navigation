import tailwindcss from '@tailwindcss/vite'
import solid from '@solidjs/vite-plugin'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'

const localApi = 'http://127.0.0.1:8791'

function siteTitle(defaultTitle: string, apiBase: string): Plugin {
  return {
    name: 'site-title',
    async transformIndexHtml(html, { server }) {
      let title = defaultTitle
      let source = 'fallback'
      if (server) {
        try {
          const res = await fetch(new URL('/api/settings/branding', apiBase), {
            signal: AbortSignal.timeout(1000),
          })
          if (res.ok) {
            const body = await res.json() as { data?: { name?: string } }
            if (typeof body.data?.name === 'string' && body.data.name.trim()) {
              title = body.data.name
              source = 'server'
            }
          }
        } catch {
          // 开发 API 尚未启动时，仍然返回正常的入口 HTML。
        }
      }

      const escaped = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      return html.replace(/<title data-site-title="fallback">[^<]*<\/title>/, () =>
        `<title data-site-title="${source}">${escaped}</title>`,
      )
    },
  }
}

// 开发时 Vite 占 4317，把 /api 和 /swagger 转给 Go。
// 构建只写 web/dist（git 忽略）：make build 会把它拷进 embed 目录，分离部署时 nginx 直接托管。
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const apiBase = env.VITE_DEV_API_TARGET || env.VITE_API_BASE || localApi
  return {
    plugins: [solid(), tailwindcss(), siteTitle(env.VITE_SITE_TITLE?.trim() || '拾贰', apiBase)],
    optimizeDeps: { exclude: ['@ui-sdk/core'] },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 4317,
      proxy: {
        '/api': { target: apiBase, changeOrigin: true },
        '/swagger': { target: apiBase, changeOrigin: true },
      },
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
    },
  }
})
