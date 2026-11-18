import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { ArrowRightLeft, CalendarDays, FolderTree, History, Link2, Settings, Tags } from 'lucide-react'
import { useEffect } from 'react'

import { ManagementLayout } from '@/components/management-layout'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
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

export function AdminLayout() {
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me })
  useEffect(() => {
    if (me.data && me.data.role !== 'admin') {
      void navigate({ to: '/me', replace: true })
    }
  }, [me.data, navigate])
  const title =
    items.find((item) => pathname.startsWith(item.to))?.label ?? '管理'

  return (
    <ManagementLayout
      label="管理后台"
      title={title}
      navigation={items.map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to}><Icon aria-hidden />{label}</Link>
      ))}
    >
      {me.isError ? (
        <div className="interior-panel p-5" role="alert">
          <p>暂时无法读取账号权限。</p>
          <Button variant="outline" className="mt-3" onClick={() => void me.refetch()}>重试</Button>
        </div>
      ) : me.data?.role === 'admin' ? (
        <Outlet />
      ) : (
        <Skeleton className="h-40 rounded-2xl" />
      )}
    </ManagementLayout>
  )
}
