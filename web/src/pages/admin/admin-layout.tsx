import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { ArrowRightLeft, CalendarDays, FolderTree, History, Link2, Menu, Settings, Tags } from 'lucide-react'
import { useEffect, useState } from 'react'

import { ThemeToggle } from '@/components/theme-toggle'
import { UserMenu } from '@/components/user-menu'
import { BrandLogo } from '@/components/branding-provider'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { api } from '@/lib/api'
import { queryKeys } from '@/lib/query'

const items = [
  { to: '/admin/links', label: '链接', icon: Link2 },
  { to: '/admin/categories', label: '分类', icon: FolderTree },
  { to: '/admin/tags', label: '标签', icon: Tags },
  { to: '/admin/calendar', label: '日程', icon: CalendarDays },
  { to: '/admin/changelog', label: '更新日志', icon: History },
  { to: '/admin/transfer', label: '导入导出', icon: ArrowRightLeft },
  { to: '/admin/settings', label: '用户与设置', icon: Settings },
] as const

function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="grid gap-1 px-3">
      {items.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:font-medium data-[status=active]:text-sidebar-accent-foreground"
        >
          <item.icon className="size-4" />
          {item.label}
        </Link>
      ))}
      <Link
        to="/"
        onClick={onNavigate}
        className="mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
      >
        返回首页
      </Link>
    </nav>
  )
}

export function AdminLayout() {
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const [menuOpen, setMenuOpen] = useState(false)
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me })
  useEffect(() => {
    if (me.data && me.data.role !== 'admin') {
      void navigate({ to: '/me' })
    }
  }, [me.data, navigate])
  const title =
    items.find((item) => pathname.startsWith(item.to))?.label ?? '管理'

  return (
    <div className="flex min-h-svh bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r bg-sidebar md:flex">
        <Link to="/" aria-label="返回首页" className="flex h-16 min-w-0 items-center px-5">
          <BrandLogo textClassName="truncate font-heading text-2xl tracking-tight" />
        </Link>
        <AdminNav />
        <p className="mt-auto px-5 py-4 text-xs text-muted-foreground">本地导航</p>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center gap-2 border-b px-3 md:px-6">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="打开菜单">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="bg-sidebar p-0">
              <SheetHeader className="px-5 pt-5">
              <SheetTitle asChild>
                <BrandLogo textClassName="truncate font-heading text-2xl tracking-tight" />
              </SheetTitle>
              </SheetHeader>
              <AdminNav onNavigate={() => setMenuOpen(false)} />
            </SheetContent>
          </Sheet>
          <h1 className="font-heading text-2xl">{title}</h1>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {me.data?.displayName || me.data?.username}
            </span>
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
