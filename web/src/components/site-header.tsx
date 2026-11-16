import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CalendarDays, LayoutGrid, Search } from 'lucide-react'
import { useEffect, useState } from 'react'

import { UserMenu } from '@/components/user-menu'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { api, getToken } from '@/lib/api'
import { queryKeys } from '@/lib/query'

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
  const loggedIn = !!getToken()
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
        <Link to="/" className="font-heading shrink-0 text-2xl tracking-tight">
          拾贰
        </Link>
        {onSearch && (
          <button
            type="button"
            onClick={onSearch}
            className="ml-auto hidden h-9 min-w-56 items-center gap-2 rounded-full border bg-card px-3 text-sm text-muted-foreground shadow-sm md:flex"
          >
            <Search className="size-4" />
            <span className="flex-1 text-left">搜索链接</span>
            <kbd className="rounded-md border bg-muted px-1.5 py-0.5 text-[10px]">{mod}K</kbd>
          </button>
        )}
        <div className="ml-auto flex items-center gap-1.5 md:ml-2">
          <Button variant="outline" size="icon" asChild aria-label="日历">
            <Link to="/calendar">
              <CalendarDays />
            </Link>
          </Button>
          {onTools && (
            <Button variant="outline" size="sm" onClick={onTools}>
              <LayoutGrid />
              应用
            </Button>
          )}
          <ThemeToggle />
          {me.data?.role === 'admin' && (
            <Button variant="outline" size="sm" className="hidden sm:inline-flex" asChild>
              <Link to="/admin/links">管理</Link>
            </Button>
          )}
          <UserMenu />
        </div>
      </div>
    </header>
  )
}
