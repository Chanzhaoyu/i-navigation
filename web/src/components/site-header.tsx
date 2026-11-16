import { Link } from '@tanstack/react-router'
import { CalendarDays, LayoutGrid, Palette, Search } from 'lucide-react'
import { useEffect, useState } from 'react'

import { ThemeToggle } from '@/components/theme-toggle'
import { useTheme } from '@/components/theme-provider'
import { UserMenu } from '@/components/user-menu'
import { Button } from '@/components/ui/button'

export function useModLabel() {
  const [label, setLabel] = useState('Ctrl')
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform) || /Mac|iPhone|iPad/.test(navigator.userAgent)) setLabel('⌘')
  }, [])
  return label
}

export function SiteHeader({
  onSearch,
  onTools,
}: {
  onSearch?: () => void
  onTools?: () => void
}) {
  const mod = useModLabel()
  const { openPanel } = useTheme()

  return (
    <header className="border-b border-border/70 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-12 max-w-[100rem] items-center gap-2 px-3 md:px-5">
        <Link to="/" className="font-heading shrink-0 text-xl tracking-tight">
          拾贰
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
