import { Link } from '@tanstack/react-router'
import { CalendarDays, History, LayoutGrid, Palette, Search } from 'lucide-react'

import { ThemeToggle } from '@/components/theme-toggle'
import { useTheme } from '@/components/theme-provider'
import { UserMenu } from '@/components/user-menu'
import { Button } from '@/components/ui/button'
import { BrandLogo } from '@/components/branding-provider'

function modLabel() {
  return /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'
}

export function SiteHeader({
  onSearch,
  onTools,
}: {
  onSearch?: () => void
  onTools?: () => void
}) {
  const mod = modLabel()
  const { openPanel } = useTheme()

  return (
    <header className="border-b border-border/70 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-12 max-w-[100rem] items-center gap-2 px-3 md:px-5">
        <Link to="/" aria-label="返回首页" className="min-w-0 shrink-0">
          <BrandLogo />
        </Link>
        {onSearch && (
          <button
            type="button"
            onClick={onSearch}
            className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full bg-muted/80 px-3 text-sm text-muted-foreground md:mx-6 md:max-w-xl"
          >
            <Search className="size-4 shrink-0" />
            <span className="flex-1 truncate text-left">搜索链接</span>
            <kbd className="hidden rounded-md border bg-muted px-1.5 py-0.5 text-[10px] sm:inline">{mod}K</kbd>
          </button>
        )}
        <div className="ml-auto flex items-center gap-1">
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
