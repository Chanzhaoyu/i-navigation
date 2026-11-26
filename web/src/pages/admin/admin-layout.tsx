import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { ArrowRightLeft, CalendarDays, FolderTree, History, Link2, Settings, Tags } from 'lucide-react'
import { useEffect } from 'react'

import { ManagementLayout, ManagementMobileSelect } from '@/components/management-layout'
import { AppIcon } from '@/components/site-icon'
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
  const { pathname, searchStr } = useRouterState({
    select: (state) => ({
      pathname: state.location.pathname,
      searchStr: state.location.searchStr,
    }),
  })
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me })
  const linksPage = pathname.startsWith('/admin/links')
  const categories = useQuery({ queryKey: queryKeys.categories, queryFn: api.categories, enabled: linksPage })
  useEffect(() => {
    if (me.data && me.data.role !== 'admin') {
      void navigate({ to: '/me', replace: true })
    }
  }, [me.data, navigate])
  const current = items.find((item) => pathname.startsWith(item.to))
  const title = current?.label ?? '管理'
  const descriptions: Record<string, string> = {
    '/admin/links': '维护公开链接、分类和首页展示顺序。',
    '/admin/categories': '管理公开展示的项目分类。',
    '/admin/tags': '维护顶部常用入口。',
    '/admin/calendar': '维护公开日程和订阅。',
    '/admin/changelog': '发布站点更新记录。',
    '/admin/transfer': '导入、导出导航数据。',
    '/admin/settings': '管理站点外观、账号和访问设置。',
  }
  const requestedCategoryId = Number(new URLSearchParams(searchStr).get('category'))
  const activeCategoryId = categories.data?.some((category) => category.id === requestedCategoryId)
    ? requestedCategoryId
    : categories.data?.[0]?.id

  return (
    <ManagementLayout
      label="管理后台"
      title={title}
      description={current ? descriptions[current.to] : undefined}
      mobileNavigation={(
        <ManagementMobileSelect
          label="管理后台"
          value={current?.to ?? '/admin/links'}
          options={items.map((item) => ({ value: item.to, label: item.label }))}
          onChange={(value) => {
            const item = items.find((entry) => entry.to === value)
            if (item) void navigate({ to: item.to })
          }}
        />
      )}
      navigation={items.map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to} className="workspace-side-item"><Icon aria-hidden className="workspace-side-symbol" /><span>{label}</span></Link>
      ))}
      sidebarExtra={linksPage && (
        <div className="workspace-side-projects management-context">
          <p className="workspace-project-heading">
            <span>链接分类</span>
            <Link to="/admin/categories" className="management-context-action">管理</Link>
          </p>
          {categories.isLoading && <Skeleton className="mx-2 h-9" />}
          {categories.isError && (
            <button type="button" className="workspace-side-item" onClick={() => void categories.refetch()}>
              分类加载失败，点击重试
            </button>
          )}
          <div className="management-category-list">
            {categories.data?.map((category) => (
              <Link
                key={category.id}
                to="/admin/links"
                search={{ category: category.id }}
                activeOptions={{ exact: true, includeSearch: true }}
                aria-current={category.id === activeCategoryId ? 'page' : undefined}
                className="workspace-side-item workspace-project-item"
              >
                <AppIcon name={category.name} icon={category.icon} className="size-5 rounded-sm p-0" />
                <span className="min-w-0 flex-1 truncate">{category.name}</span>
                <span className="workspace-count">{category.linkCount}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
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
