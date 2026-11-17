import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  ArrowRightLeft,
  CalendarDays,
  FolderTree,
  History,
  House,
  LayoutGrid,
  Link2,
  Moon,
  Palette,
  Plus,
  Settings,
  Shuffle,
  Sun,
  Tags,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'

import { AppIcon } from '@/components/site-icon'
import { useTheme } from '@/components/theme-provider'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { api, getToken } from '@/lib/api'
import { hostnameOf } from '@/lib/format'
import { envFor, fillTemplate, mergedValues, missingRequired } from '@/lib/link-template'
import { queryKeys } from '@/lib/query'
import type { PublicCategory, PublicLink } from '@/lib/types'
import { recordVisit } from '@/lib/visits'
import { requestWidgetSettings } from '@/lib/widget-settings'

type RouteTarget =
  | '/'
  | '/calendar'
  | '/changelog'
  | '/apps'
  | '/me'
  | '/admin/links'
  | '/admin/categories'
  | '/admin/tags'
  | '/admin/calendar'
  | '/admin/changelog'
  | '/admin/transfer'
  | '/admin/settings'

export function CommandPalette({
  open,
  onOpenChange,
  categories,
  currentEnv,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: PublicCategory[]
  currentEnv: string
}) {
  const navigate = useNavigate()
  const { resolvedTheme, setTheme, openPanel } = useTheme()
  const loggedIn = !!getToken()
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })
  const favorites = useQuery({ queryKey: queryKeys.favorites, queryFn: api.favorites, enabled: loggedIn })
  const isAdmin = me.data?.role === 'admin'
  const favoriteLinks = (favorites.data?.ids ?? [])
    .map((id) => categories.flatMap((category) => category.links).find((link) => link.id === id))
    .filter((link): link is PublicLink => link != null)

  function run(action: () => void) {
    onOpenChange(false)
    action()
  }

  function go(to: RouteTarget) {
    run(() => void navigate({ to }))
  }

  function openRandomFavorite() {
    if (favoriteLinks.length === 0) {
      toast.error('还没有收藏链接')
      return
    }
    const link = favoriteLinks[Math.floor(Math.random() * favoriteLinks.length)]
    const env = envFor(link, currentEnv)
    const values = mergedValues(link)
    const missing = missingRequired(link, values)
    if (missing.length > 0) {
      toast.error(`请先在首页卡片里填写${missing.map((item) => item.label || item.key).join('、')}`)
      return
    }
    recordVisit(link.id)
    window.open(fillTemplate(env.url, values), '_blank', 'noopener,noreferrer')
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="命令面板"
      description="搜索链接、前往页面或执行快捷操作"
    >
      <CommandInput placeholder="搜索链接、页面或操作" />
      <CommandList>
        <CommandEmpty>没有匹配的链接或命令</CommandEmpty>
        <CommandGroup heading="快捷操作">
          {isAdmin && (
            <CommandItem
              value="新建链接 添加 书签 new link"
              onSelect={() => run(() => void navigate({ to: '/admin/links', search: { new: true } }))}
            >
              <Plus />
              新建链接
            </CommandItem>
          )}
          {loggedIn && favoriteLinks.length > 0 && (
            <CommandItem value="随机收藏 随便看看 random favorite" onSelect={() => run(openRandomFavorite)}>
              <Shuffle />
              打开随机收藏
            </CommandItem>
          )}
          <CommandItem
            value="切换明暗 深色 浅色 theme dark light"
            onSelect={() => run(() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'))}
          >
            {resolvedTheme === 'dark' ? <Sun /> : <Moon />}
            {resolvedTheme === 'dark' ? '切换到浅色' : '切换到深色'}
          </CommandItem>
          <CommandItem value="外观 主题 设置 appearance theme" onSelect={() => run(openPanel)}>
            <Palette />
            打开外观设置
          </CommandItem>
          {loggedIn && (
            <CommandItem
              value="首页组件 今日面板 widgets weather rss todo"
              onSelect={() => run(() => {
                requestWidgetSettings()
                void navigate({ to: '/' })
              })}
            >
              <Settings />
              设置首页组件
            </CommandItem>
          )}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="页面">
          <CommandItem value="首页 导航 home" onSelect={() => go('/')}>
            <House />
            首页
          </CommandItem>
          <CommandItem value="日历 日程 待办 calendar" onSelect={() => go('/calendar')}>
            <CalendarDays />
            日历
          </CommandItem>
          <CommandItem value="更新日志 版本 发布 changelog release notes" onSelect={() => go('/changelog')}>
            <History />
            更新日志
          </CommandItem>
          <CommandItem value="应用 工具 apps tools" onSelect={() => go('/apps')}>
            <LayoutGrid />
            应用中心
          </CommandItem>
          {loggedIn && (
            <CommandItem value="我的 账号 私人 me account" onSelect={() => go('/me')}>
              <UserRound />
              我的空间
            </CommandItem>
          )}
        </CommandGroup>
        {isAdmin && (
          <>
            <CommandSeparator />
            <CommandGroup heading="管理后台">
              <CommandItem value="管理 链接 admin links" onSelect={() => go('/admin/links')}>
                <Link2 />
                链接管理
              </CommandItem>
              <CommandItem value="管理 分类 admin categories" onSelect={() => go('/admin/categories')}>
                <FolderTree />
                分类管理
              </CommandItem>
              <CommandItem value="管理 标签 admin tags" onSelect={() => go('/admin/tags')}>
                <Tags />
                标签管理
              </CommandItem>
              <CommandItem value="管理 日程 订阅 admin calendar" onSelect={() => go('/admin/calendar')}>
                <CalendarDays />
                日程与订阅
              </CommandItem>
              <CommandItem value="管理 更新日志 版本 发布 admin changelog" onSelect={() => go('/admin/changelog')}>
                <History />
                更新日志管理
              </CommandItem>
              <CommandItem value="导入 导出 备份 import export backup" onSelect={() => go('/admin/transfer')}>
                <ArrowRightLeft />
                导入导出
              </CommandItem>
              <CommandItem value="用户 设置 管理 admin settings users" onSelect={() => go('/admin/settings')}>
                <Settings />
                用户与设置
              </CommandItem>
            </CommandGroup>
          </>
        )}
        {categories.map((category) => (
          <CommandGroup key={category.id} heading={category.name}>
            {category.links.map((link) => {
              const env = envFor(link, currentEnv)
              return (
                <CommandItem
                  key={link.id}
                  value={`${category.name} ${link.name} ${link.description} ${link.url} ${(link.envs ?? []).map((env) => env.url).join(' ')}`}
                  onSelect={() => {
                    const values = mergedValues(link)
                    const missing = missingRequired(link, values)
                    if (missing.length > 0) {
                      toast.error(`请先在首页卡片里填写${missing.map((item) => item.label || item.key).join('、')}`)
                      onOpenChange(false)
                      return
                    }
                    recordVisit(link.id)
                    window.open(fillTemplate(env.url, values), '_blank', 'noopener,noreferrer')
                    onOpenChange(false)
                  }}
                >
                  <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-7 rounded-lg text-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{link.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {hostnameOf(env.url)}
                    </span>
                  </span>
                </CommandItem>
              )
            })}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  )
}
