import type { JSX } from '@solidjs/web'
import { createSignal, untrack, createMemo, createEffect, onSettled, createContext, useContext } from 'solid-js'

import { toast } from '@/components/ui/toast'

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
  openPanel: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

// 首屏颜色由 index.html 的小脚本先写上。这里同步外观状态，并在登录后跟服务器对齐。
export function ThemeProvider(props: { children: JSX.Element }) {
  const stored = readStored()
  const [appearance, setAppearanceState] = createSignal<Appearance>(untrack(() =>
    (!getToken() && readGuestAppearance()) || stored?.appearance || defaultAppearance),
  )
  const [panelOpen, setPanelOpen] = createSignal(false)
  let source: 'user' | 'site' = !getToken() && readGuestAppearance() ? 'user' : stored?.source ?? 'site'
  let dirty = !!getToken() && stored?.pending === true
  let latest = untrack(appearance)
  let revision = 0
  let saves = Promise.resolve()
  let tokenRef = getToken()
  const [systemDark, setSystemDark] = createSignal(untrack(() => resolveMode('system') === 'dark'))

  createEffect(appearance, (current) => {
    latest = current
    applyAppearance(current)
    const token = getToken()
    writeStored(current, source, !!token && dirty)
    if (!token) {
      if (source === 'user') writeGuestAppearance(current)
      return
    }
    if (!dirty) return
    const version = revision
    const timer = window.setTimeout(() => {
      saves = saves.then(async () => {
        if (getToken() !== token) return
        try {
          const saved = await api.savePreferences(current)
          if (getToken() !== token || revision !== version) return
          if (!Object.hasOwn(saved, 'bannerWeather')) return
          dirty = false
          writeStored(current, 'user')
        } catch {
          if (getToken() === token) toast.error('外观暂未同步，请再试一次', { id: 'appearance-sync' })
        }
      })
    }, 400)
    return () => window.clearTimeout(timer)
  })

  onSettled(() => {
    let cancel = false
    let version = 0
    async function sync() {
      const current = ++version
      const token = getToken()
      if (dirty || (!token && source === 'user')) return
      if (token) {
        try {
          const mine = await api.preferences()
          if (cancel || current !== version || dirty) return
          if (mine.saved) {
            dirty = false
            source = 'user'
            setAppearanceState(normalizeAppearance(mine.appearance))
            return
          }
        } catch {
          return
        }
      }
      try {
        const site = await api.siteTheme()
        if (cancel || current !== version || dirty) return
        dirty = false
        source = 'site'
        setAppearanceState(normalizeAppearance(site))
      } catch {
        /* 站点默认拿不到就继续用本地或内置默认。 */
      }
    }
    const onAuthChanged = () => {
      const token = getToken()
      if (token === tokenRef) return
      tokenRef = token
      revision++
      dirty = false
      source = 'site'
      if (!token) {
        const guest = readGuestAppearance()
        if (guest) source = 'user'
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
  })

  onSettled(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystemDark(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  })

  const resolvedTheme = createMemo(() => {
    const mode = appearance().mode
    return mode === 'system' ? (systemDark() ? 'dark' : 'light') : mode
  })
  createEffect(resolvedTheme, (theme) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  })

  function setAppearance(patch: Partial<Appearance>) {
    const next = normalizeAppearance({ ...latest, ...patch })
    const token = getToken()
    revision++
    dirty = !!token
    source = 'user'
    latest = next
    writeStored(next, 'user', !!token)
    if (!token) writeGuestAppearance(next)
    setAppearanceState(next)
  }

  return (
    <ThemeContext
      value={{
        get appearance() { return appearance() },
        get theme() { return appearance().mode },
        get resolvedTheme() { return resolvedTheme() },
        setTheme: (mode) => setAppearance({ mode }),
        setAppearance,
        openPanel: () => setPanelOpen(true),
      }}
    >
      <div class="theme-backdrop" />
      <div class="theme-overlay" />
      {props.children}
      <ThemePanel open={panelOpen()} onOpenChange={setPanelOpen} />
    </ThemeContext>
  )
}

export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) throw new Error('useTheme 必须放在 ThemeProvider 里')
  return value
}
