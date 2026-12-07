import { Link } from '@tanstack/react-router'
import { CalendarDays, History, LayoutGrid, Menu, Moon, PanelsTopLeft, Palette, Search, Settings2, Sun, Zap } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import { BrandLogo } from '@/components/branding-provider'
import { useTheme } from '@/components/theme-provider'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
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
  const appearanceRequested = useRef(false)
  const [scrolled, setScrolled] = useState(false)
  const mod = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'

  // 滚动后给顶栏一层分隔，避免内容从半透明栏下穿过去。
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className="workspace-header border-b border-border/70 backdrop-blur-xl" data-scrolled={scrolled ? '' : undefined}>
      <div className="workspace-frame workspace-toolbar relative mx-auto flex items-center gap-2 sm:gap-4">
        <Link to="/" aria-label="返回首页" className="min-w-0" onClick={() => {
          setNavOpen(false)
          onHome?.()
        }}>
          <BrandLogo
            compassFallback
            iconClassName="workspace-brand-icon size-8 rounded-lg text-base"
            textClassName="max-w-36 truncate text-base font-bold tracking-tight sm:text-lg"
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
        <div aria-label="站点工具" className={`workspace-utilities flex shrink-0 items-center ${onSearch ? '' : 'ms-auto'}`}>
          {onTools && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="快捷工具" aria-haspopup="dialog" onClick={onTools}><Zap aria-hidden /></Button>
              </TooltipTrigger>
              <TooltipContent>快捷工具</TooltipContent>
            </Tooltip>
          )}
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild><Button ref={appearanceTrigger} variant="ghost" size="icon" aria-label="外观设置"><Settings2 aria-hidden /></Button></DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>外观设置</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" onCloseAutoFocus={(event) => {
              if (!appearanceRequested.current) return
              event.preventDefault()
              appearanceRequested.current = false
              openPanel(appearanceTrigger.current)
            }}>
              <DropdownMenuItem onSelect={() => setTheme(dark ? 'light' : 'dark')}>
                {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}{dark ? '切换到浅色' : '切换到深色'}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => { appearanceRequested.current = true }}><Palette aria-hidden />自定义外观</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <UserMenu prominent />
        </div>
      </div>
    </header>
  )
}
