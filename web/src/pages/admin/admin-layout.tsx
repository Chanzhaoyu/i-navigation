import { createMemo, createEffect, For } from 'solid-js'

import { useLocation, useNavigate, type RouteSectionProps } from '@solidjs/router'
import { ArrowRightLeft, CalendarDays, FolderTree, History, Link2, Settings, Tags } from '@lucide/solid'

import { ManagementLayout } from '@/components/management-layout'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { useAppQuery, queryKeys } from '@/lib/query'

const items = [
  { to: '/admin/links', label: '链接', icon: Link2 },
  { to: '/admin/categories', label: '分类', icon: FolderTree },
  { to: '/admin/tags', label: '标签', icon: Tags },
  { to: '/admin/calendar', label: '日程', icon: CalendarDays },
  { to: '/admin/changelog', label: '更新日志', icon: History },
  { to: '/admin/transfer', label: '导入导出', icon: ArrowRightLeft },
  { to: '/admin/settings', label: '用户与设置', icon: Settings },
] as const

export function AdminLayout(props: RouteSectionProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const me = useAppQuery(() => ({ queryKey: queryKeys.me, queryFn: api.me }))
  createEffect(
    () => me.data?.role,
    (role) => {
      if (role && role !== 'admin') {
        navigate('/me', { replace: true })
      }
    },
  )
  const title = createMemo(() => items.find((item) => location.pathname.startsWith(item.to))?.label ?? '管理')

  return (
    <ManagementLayout
      label="管理后台"
      title={title()}
      navigation={
        <For each={items}>
          {({ to, label, icon: Icon }) => (
            <a href={to} aria-current={location.pathname === to ? 'page' : undefined}>
              <Icon aria-hidden="true" />
              {label}
            </a>
          )}
        </For>
      }
    >
      {me.isError ? (
        <div class="interior-panel p-5" role="alert">
          <p>暂时无法读取账号权限。</p>
          <Button variant="outline" class="mt-3" onClick={() => void me.refetch()}>
            重试
          </Button>
        </div>
      ) : me.data?.role === 'admin' ? (
        props.children
      ) : (
        <Skeleton class="h-40 rounded-2xl" />
      )}
    </ManagementLayout>
  )
}
