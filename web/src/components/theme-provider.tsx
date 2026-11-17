import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

import { ThemePanel } from '@/components/theme-panel'
import { AUTH_CHANGED_EVENT, api, getToken } from '@/lib/api'
import {
  applyAppearance,
  defaultAppearance,
  normalizeAppearance,
  readStored,
  resolveMode,
  writeStored,
  type Appearance,
  type ThemeMode,
} from '@/lib/appearance'

type ThemeContextValue = {
  appearance: Appearance
  theme: ThemeMode
  resolvedTheme: 'light' | 'dark'
  setTheme: (mode: ThemeMode) => void
  setAppearance: (patch: Partial<Appearance>) => void
  openPanel: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

// 首屏颜色由 index.html 的小脚本先写上。这里同步 React 状态，并在登录后跟服务器对齐。
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [stored] = useState(readStored)
  const [appearance, setAppearanceState] = useState<Appearance>(stored?.appearance ?? defaultAppearance)
  const [panelOpen, setPanelOpen] = useState(false)
  const source = useRef<'user' | 'site'>(stored?.source ?? 'site')
  const dirty = useRef(false)

  useEffect(() => {
    applyAppearance(appearance)
    writeStored(appearance, source.current)
    if (!dirty.current || !getToken()) return
    const timer = window.setTimeout(() => {
      void api.savePreferences(appearance).catch(() => {
        /* 下一轮再试。本地已经记下来了，刷新不会丢。 */
      })
    }, 400)
    return () => window.clearTimeout(timer)
  }, [appearance])

  useEffect(() => {
    let cancel = false
    let version = 0
    async function sync() {
      const current = ++version
      if (getToken()) {
        try {
          const mine = await api.preferences()
          if (cancel || current !== version) return
          if (mine.saved) {
            dirty.current = false
            source.current = 'user'
            setAppearanceState(normalizeAppearance(mine.appearance))
            return
          }
        } catch {
          return
        }
      }
      try {
        const site = await api.siteTheme()
        if (cancel || current !== version) return
        dirty.current = false
        source.current = 'site'
        setAppearanceState(normalizeAppearance(site))
      } catch {
        /* 站点默认拿不到就继续用本地或内置默认。 */
      }
    }
    const onAuthChanged = () => {
      dirty.current = false
      void sync()
    }
    void sync()
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged)
    return () => {
      cancel = true
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged)
    }
  }, [])

  useEffect(() => {
    if (appearance.mode !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyAppearance(appearance)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [appearance])

  function setAppearance(patch: Partial<Appearance>) {
    dirty.current = true
    source.current = 'user'
    setAppearanceState((current) => normalizeAppearance({ ...current, ...patch }))
  }

  return (
    <ThemeContext.Provider
      value={{
        appearance,
        theme: appearance.mode,
        resolvedTheme: resolveMode(appearance.mode),
        setTheme: (mode) => setAppearance({ mode }),
        setAppearance,
        openPanel: () => setPanelOpen(true),
      }}
    >
      <div className="theme-backdrop" />
      <div className="theme-overlay" />
      {children}
      <ThemePanel open={panelOpen} onOpenChange={setPanelOpen} />
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) throw new Error('useTheme 必须放在 ThemeProvider 里')
  return value
}
