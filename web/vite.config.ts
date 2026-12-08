import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'

const localApi = 'http://127.0.0.1:3333'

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
        }
      }

      const escaped = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      return html.replace(/<title data-site-title="fallback">[^<]*<\/title>/, () =>
        `<title data-site-title="${source}">${escaped}</title>`,
      )
    },
  }
}

function apiBaseScript(apiBase: string): Plugin {
  return {
    name: 'api-base',
    transformIndexHtml(html) {
      const value = apiBase.trim().replace(/\/+$/, '')
      return html.replaceAll('__API_BASE_VALUE__', () => JSON.stringify(value))
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [
      react(),
      tailwindcss(),
      siteTitle(env.VITE_SITE_TITLE?.trim() || '拾贰', env.VITE_API_BASE || localApi),
      apiBaseScript(env.VITE_API_BASE ?? ''),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 4317,
      proxy: {
        '/api': { target: localApi, changeOrigin: true },
        '/swagger': { target: localApi, changeOrigin: true },
      },
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      chunkSizeWarningLimit: 700,
      cssCodeSplit: true,
      reportCompressedSize: true,
    },
  }
})
