import { Link } from '@tanstack/react-router'
import { CalendarDays, History, LayoutGrid, Palette, Search } from 'lucide-react'

import { ThemeToggle } from '@/components/theme-toggle'
import { useTheme } from '@/components/theme-provider'
import { UserMenu } from '@/components/user-menu'
import { Button } from '@/components/ui/button'
import { BrandLogo } from '@/components/branding-provider'
import { cn } from '@/lib/utils'

function modLabel() {
  return /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'
}

export function SiteHeader({
  onSearch,
  onTools,
  workspace = false,
}: {
  onSearch?: () => void
  onTools?: () => void
  workspace?: boolean
}) {
  const mod = modLabel()
  const { openPanel } = useTheme()

  return (
    <header className={cn('border-b border-border/70 backdrop-blur-xl', workspace ? 'workspace-header' : 'bg-background/85')}>
      <div className={cn('mx-auto flex items-center', workspace ? 'workspace-frame min-h-13 gap-1.5 sm:gap-3' : 'h-12 max-w-[100rem] gap-2 px-3 md:px-5')}>
        <Link to="/" aria-label="返回首页" className={workspace ? 'min-w-0 shrink sm:shrink-0 md:w-[var(--workspace-rail)]' : 'min-w-0 shrink-0'}>
          <BrandLogo
            iconClassName={workspace ? 'size-8 rounded-lg text-base max-[360px]:hidden' : undefined}
            textClassName={workspace ? 'max-w-44 truncate font-heading text-base tracking-tight min-[360px]:text-lg sm:text-2xl' : undefined}
          />
        </Link>
        {onSearch && (
          <button
            type="button"
            onClick={onSearch}
            aria-label="搜索链接"
            aria-haspopup="dialog"
            className={cn('flex min-w-0 items-center gap-2 text-sm text-muted-foreground hover:text-foreground', workspace ? 'workspace-search h-9 w-9 shrink-0 justify-center rounded-lg sm:w-full sm:max-w-sm sm:flex-1 sm:justify-start sm:px-3' : 'h-8 flex-1 rounded-full bg-muted/80 px-3 md:mx-6 md:max-w-xl')}
          >
            <Search className="size-4 shrink-0" />
            <span className={cn('flex-1 truncate text-left', workspace && 'hidden sm:block')}>搜索链接</span>
            <kbd className="hidden rounded border bg-card px-1.5 py-0.5 font-sans text-[10px] leading-none sm:inline">{mod} K</kbd>
          </button>
        )}
        <div aria-label="站点工具" className={cn('ml-auto flex shrink-0 items-center', workspace ? 'gap-0 max-sm:[&_[data-size=icon]]:size-7 sm:gap-1' : 'gap-1')}>
          <Button variant="ghost" size="icon" asChild aria-label="更新日志">
            <Link to="/changelog">
              <History />
            </Link>
          </Button>
          <Button variant="ghost" size="icon" asChild aria-label="日历">
            <Link to="/calendar">
              <CalendarDays />
            </Link>
          </Button>
          {onTools && (
            <Button variant="ghost" size="icon" aria-label="应用" onClick={onTools}>
              <LayoutGrid />
            </Button>
          )}
          <ThemeToggle />
          <Button variant="ghost" size="icon" aria-label="外观" onClick={openPanel}>
            <Palette />
          </Button>
          <UserMenu />
        </div>
      </div>
    </header>
  )
}
