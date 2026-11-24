import { createSignal, createUniqueId, For } from 'solid-js'
import { CalendarDays, History, LayoutGrid, Menu, PanelsTopLeft, Palette, Search, Zap } from '@lucide/solid'

import { BrandLogo } from '@/components/branding-provider'
import { ThemeToggle } from '@/components/theme-toggle'
import { useTheme } from '@/components/theme-provider'
import { Button } from '@/components/ui/button'
import { UserMenu } from '@/components/user-menu'

const destinations = [
  { to: '/', label: '工作台', icon: PanelsTopLeft },
  { to: '/calendar', label: '日历', icon: CalendarDays },
  { to: '/apps', label: '应用', icon: LayoutGrid },
  { to: '/changelog', label: '更新日志', icon: History },
] as const

export function SiteHeader(props: {
  onSearch?: () => void
  onTools?: () => void
}) {
  const theme = useTheme()
  const [navOpen, setNavOpen] = createSignal(false)
  const navId = createUniqueId()
  let navTrigger: HTMLButtonElement | null = null
  const mod = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'

  return (
    <header class="workspace-header border-b border-border/70 backdrop-blur-xl">
      <div class="workspace-frame workspace-toolbar relative mx-auto flex items-center gap-2 sm:gap-4">
        <a href="/" aria-label="返回首页" class="min-w-0" onClick={() => setNavOpen(false)}>
          <BrandLogo
            compassFallback
            iconClassName="workspace-brand-icon size-8 rounded-lg text-base"
            textClassName="max-w-36 truncate text-base font-bold tracking-tight sm:text-lg"
          />
        </a>
        <div
          class="contents"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && navOpen()) {
              setNavOpen(false)
              navTrigger?.focus()
            }
          }}
        >
          <Button
            ref={(element) => { navTrigger = element }}
            type="button"
            variant="ghost"
            size="icon"
            class="md:hidden"
            aria-label="站点导航"
            aria-expanded={(navOpen()) ? 'true' : 'false'}
            aria-controls={navId}
            onClick={() => setNavOpen((open) => !open)}
          ><Menu /></Button>
          <nav id={navId} aria-label="主导航" data-open={navOpen() ? '' : undefined} class="workspace-primary-nav">
            <For each={destinations}>{({ to, label, icon: Icon }) => (
              <a href={to} onClick={() => setNavOpen(false)}>
                <Icon aria-hidden="true" />{label}
              </a>
            )}</For>
          </nav>
        </div>
        {props.onSearch && (
          <button
            type="button"
            onClick={props.onSearch}
            aria-label="搜索链接"
            aria-haspopup="dialog"
            class="workspace-search ms-auto flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-full text-sm text-muted-foreground hover:text-foreground min-[56rem]:w-40 min-[56rem]:justify-start min-[56rem]:px-3"
          >
            <Search aria-hidden="true" class="size-4 shrink-0" />
            <span class="hidden flex-1 truncate text-left min-[56rem]:block">搜索链接</span>
            <kbd class="hidden rounded border bg-card px-1.5 py-0.5 font-sans text-[10px] leading-none min-[56rem]:inline">{mod} K</kbd>
          </button>
        )}
        <div aria-label="站点工具" class={`workspace-utilities flex shrink-0 items-center ${props.onSearch ? '' : 'ms-auto'}`}>
          {props.onTools && <Button variant="ghost" size="icon" aria-label="快捷工具" title="快捷工具" onClick={props.onTools}><Zap /></Button>}
          <ThemeToggle />
          <Button variant="ghost" size="icon" aria-label="外观" title="外观" onClick={theme.openPanel}><Palette /></Button>
          <UserMenu prominent />
        </div>
      </div>
    </header>
  )
}
