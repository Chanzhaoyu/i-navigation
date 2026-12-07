import { Link } from '@tanstack/react-router'
import { CalendarDays, History, LayoutGrid, Menu, Moon, PanelsTopLeft, Palette, Search, Sun, Zap } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import { BrandLogo } from '@/components/branding-provider'
import { useTheme } from '@/components/theme-provider'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { UserMenu } from '@/components/user-menu'

const destinations = [
  { to: '/', label: '工作台', icon: PanelsTopLeft },
  { to: '/calendar', label: '日历', icon: CalendarDays },
  { to: '/apps', label: '应用', icon: LayoutGrid },
  { to: '/changelog', label: '更新日志', icon: History },
] as const

export function SiteHeader({ onHome, onSearch, onTools }: {
  onHome?: () => void
  onSearch?: () => void
  onTools?: () => void
}) {
  const { openPanel, resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  const [navOpen, setNavOpen] = useState(false)
  const navId = useId()
  const navTrigger = useRef<HTMLButtonElement>(null)
  const appearanceTrigger = useRef<HTMLButtonElement>(null)
  const [scrolled, setScrolled] = useState(false)
  const mod = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'

  useEffect(() => {
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        setScrolled(window.scrollY > 4)
      })
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <header className="workspace-header" data-scrolled={scrolled ? '' : undefined}>
      <div className="workspace-frame workspace-toolbar relative mx-auto flex items-center gap-2 sm:gap-3">
        <Link to="/" aria-label="返回首页" className="min-w-0 shrink-0" onClick={() => {
          setNavOpen(false)
          onHome?.()
        }}>
          <BrandLogo
            compassFallback
            iconClassName="workspace-brand-icon size-8 rounded-[0.55rem] text-base"
            textClassName="max-w-40 truncate text-[15px] font-semibold tracking-tight"
          />
        </Link>
        <div
          className="contents"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && navOpen) {
              setNavOpen(false)
              navTrigger.current?.focus()
            }
          }}
        >
          <Button
            ref={navTrigger}
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="站点导航"
            aria-expanded={navOpen}
            aria-controls={navId}
            onClick={() => setNavOpen((open) => !open)}
          ><Menu /></Button>
          <nav id={navId} aria-label="主导航" data-open={navOpen} className="workspace-primary-nav">
            {destinations.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} activeOptions={{ exact: to === '/' }} onClick={() => {
                setNavOpen(false)
                if (to === '/') onHome?.()
              }}>
                <Icon aria-hidden />{label}
              </Link>
            ))}
          </nav>
        </div>
        {onSearch && (
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true })
              onSearch()
            }}
            aria-label="搜索链接"
            aria-haspopup="dialog"
            aria-keyshortcuts="Meta+K Control+K"
            className="workspace-search ms-auto"
          >
            <Search aria-hidden className="size-4 shrink-0" />
            <span className="workspace-search-label min-w-0 flex-1 truncate text-start">搜索链接或项目</span>
            <kbd className="workspace-search-key">{mod} K</kbd>
          </button>
        )}
        <div aria-label="站点工具" className={`workspace-utilities flex shrink-0 items-center gap-0.5 ${onSearch ? '' : 'ms-auto'}`}>
          {onTools && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="快捷工具" aria-haspopup="dialog" onClick={onTools}><Zap aria-hidden /></Button>
              </TooltipTrigger>
              <TooltipContent>快捷工具</TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={dark ? '切换到浅色主题' : '切换到深色主题'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
                {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{dark ? '浅色主题' : '深色主题'}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button ref={appearanceTrigger} variant="outline" size="icon" aria-label="外观与配色" aria-haspopup="dialog" onClick={() => openPanel(appearanceTrigger.current)}><Palette aria-hidden /></Button>
            </TooltipTrigger>
            <TooltipContent>外观与配色</TooltipContent>
          </Tooltip>
          <UserMenu prominent />
        </div>
      </div>
    </header>
  )
}
