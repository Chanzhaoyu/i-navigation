import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { ThemePanel } from '@/components/theme-panel'
import { AUTH_CHANGED_EVENT, api, getToken } from '@/lib/api'
import {
  applyAppearance,
  defaultAppearance,
  normalizeAppearance,
  readStored,
  readGuestAppearance,
  writeGuestAppearance,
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
  openPanel: (invoker: HTMLElement | null) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

// 首屏颜色由 index.html 的小脚本先写上。这里同步 React 状态，并在登录后跟服务器对齐。
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [stored] = useState(readStored)
  const [appearance, setAppearanceState] = useState<Appearance>(() =>
    (!getToken() && readGuestAppearance()) || stored?.appearance || defaultAppearance,
  )
  const [panelOpen, setPanelOpen] = useState(false)
  const panelInvoker = useRef<HTMLElement | null>(null)
  const source = useRef<'user' | 'site'>(!getToken() && readGuestAppearance() ? 'user' : stored?.source ?? 'site')
  const dirty = useRef(!!getToken() && stored?.pending === true)
  const latest = useRef(appearance)
  const revision = useRef(0)
  const saves = useRef(Promise.resolve())
  const tokenRef = useRef(getToken())
  const [systemDark, setSystemDark] = useState(() => resolveMode('system') === 'dark')

  useEffect(() => {
    latest.current = appearance
    applyAppearance(appearance)
    const token = getToken()
    writeStored(appearance, source.current, !!token && dirty.current)
    if (!token) {
      if (source.current === 'user') writeGuestAppearance(appearance)
      return
    }
    if (!dirty.current) return
    const version = revision.current
    const timer = window.setTimeout(() => {
      saves.current = saves.current.then(async () => {
        if (getToken() !== token) return
        try {
          const saved = await api.savePreferences(appearance)
          if (getToken() !== token || revision.current !== version) return
          if (!Object.hasOwn(saved, 'bannerWeather')) return
          dirty.current = false
          writeStored(appearance, 'user')
        } catch {
          if (getToken() === token) toast.error('外观暂未同步，请再试一次', { id: 'appearance-sync' })
        }
      })
    }, 400)
    return () => window.clearTimeout(timer)
  }, [appearance])

  useEffect(() => {
    let cancel = false
    let version = 0
    async function sync() {
      const current = ++version
      const token = getToken()
      if (dirty.current || (!token && source.current === 'user')) return
      if (token) {
        try {
          const mine = await api.preferences()
          if (cancel || current !== version || dirty.current) return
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
        if (cancel || current !== version || dirty.current) return
        dirty.current = false
        source.current = 'site'
        setAppearanceState(normalizeAppearance(site))
      } catch {
        /* 站点默认拿不到就继续用本地或内置默认。 */
      }
    }
    const onAuthChanged = () => {
      const token = getToken()
      if (token === tokenRef.current) return
      tokenRef.current = token
      revision.current++
      dirty.current = false
      source.current = 'site'
      if (!token) {
        const guest = readGuestAppearance()
        if (guest) source.current = 'user'
        setAppearanceState(guest ?? defaultAppearance)
      }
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
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystemDark(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const resolvedTheme = appearance.mode === 'system' ? (systemDark ? 'dark' : 'light') : appearance.mode
  useEffect(() => {
    const root = document.documentElement
    const next = resolvedTheme === 'dark'
    if (root.classList.contains('dark') === next) return
    // 明暗切换不要瞬跳：短暂开启一次颜色过渡，结束后再关掉，避免影响其它交互。
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!reduce) {
      root.classList.add('theme-transition')
      window.setTimeout(() => root.classList.remove('theme-transition'), 260)
    }
    root.classList.toggle('dark', next)
  }, [resolvedTheme])

  function setAppearance(patch: Partial<Appearance>) {
    const next = normalizeAppearance({ ...latest.current, ...patch })
    const token = getToken()
    revision.current++
    dirty.current = !!token
    source.current = 'user'
    latest.current = next
    writeStored(next, 'user', !!token)
    if (!token) writeGuestAppearance(next)
    setAppearanceState(next)
  }

  return (
    <ThemeContext.Provider
      value={{
        appearance,
        theme: appearance.mode,
        resolvedTheme,
        setTheme: (mode) => setAppearance({ mode }),
        setAppearance,
        openPanel: (invoker) => {
          panelInvoker.current = invoker
          setPanelOpen(true)
        },
      }}
    >
      <div className="theme-backdrop" />
      <div className="theme-overlay" />
      {children}
      <ThemePanel open={panelOpen} onOpenChange={setPanelOpen} restoreFocus={() => panelInvoker.current?.focus()} />
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) throw new Error('useTheme 必须放在 ThemeProvider 里')
  return value
}
