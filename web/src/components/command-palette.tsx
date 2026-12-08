import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRightLeft,
  ArrowUpRight,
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
  X,
} from 'lucide-react'

import { LinkLabel } from '@/components/link-label'
import { ParamDialog } from '@/components/param-dialog'
import { AppIcon } from '@/components/site-icon'
import { useTheme } from '@/components/theme-provider'
import { Button } from '@/components/ui/button'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command'
import { api, getToken } from '@/lib/api'
import { hostnameOf } from '@/lib/format'
import { groupEnvironmentVariants, linkEnvironment, linkEnvironments } from '@/lib/link-environment'
import { fillTemplate, mergedValues, missingRequired } from '@/lib/link-template'
import { queryKeys } from '@/lib/query'
import type { PublicCategory, PublicLink, Tag } from '@/lib/types'
import { recordVisit } from '@/lib/visits'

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

function randomLink(links: PublicLink[]) {
  return links[Math.floor(Math.random() * links.length)]
}

export function CommandPalette({
  open,
  onOpenChange,
  onHome,
  categories,
  recentLinks,
  tags = [],
  environmentLabel,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onHome: () => void
  categories: PublicCategory[]
  recentLinks: PublicLink[]
  tags?: Tag[]
  environmentLabel?: string
}) {
  const navigate = useNavigate()
  const { resolvedTheme, setTheme, openPanel } = useTheme()
  const loggedIn = !!getToken()
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })
  const favorites = useQuery({ queryKey: queryKeys.favorites, queryFn: api.favorites, enabled: loggedIn })
  const isAdmin = me.data?.role === 'admin'
  const [query, setQuery] = useState('')
  const [paramsLink, setParamsLink] = useState<PublicLink | null>(null)
  const [pinyin, setPinyin] = useState<typeof import('pinyin-pro')['pinyin']>()
  const previousFocus = useRef<HTMLElement | null>(null)
  const deferredSelection = useRef<{ type: 'parameters'; link: PublicLink } | { type: 'appearance' } | null>(null)
  const searchIndex = useMemo(() => new Map(categories.flatMap((category) => category.links.map((link) => {
    const kind = linkEnvironment(link.label)
    const env = kind && linkEnvironments[kind]
    const visibleWords = [link.name, category.name, link.description, link.label, env ? env.label : '']
    const romanized = pinyin ? visibleWords.flatMap((word) => {
      if (!word || !/\p{Script=Han}/u.test(word)) return []
      const syllables = pinyin(word, { toneType: 'none', nonZh: 'consecutive', type: 'array' })
      return [syllables.join(' '), syllables.join(''), pinyin(word, { toneType: 'none', pattern: 'first', nonZh: 'consecutive', type: 'array' }).join('')]
    }) : []
    const keywords = [...visibleWords, link.url, ...(env ? env.aliases : []), ...romanized]
    return [link.id, { categoryName: category.name, keywords }] as const
  }))), [categories, pinyin])
  const favoriteLinks = useMemo(() => {
    const ids = new Set(favorites.data?.ids ?? [])
    return categories.flatMap(({ links }) => links.filter(({ id }) => ids.has(id)))
  }, [categories, favorites.data])
  const hasQuery = query.trim().length > 0
  const suggestedLinks = hasQuery ? [] : (recentLinks.length > 0 ? recentLinks : categories.flatMap(({ links }) => links)).slice(0, 6)

  // 只做子串匹配：cmdk 默认的字符子序列会把很长的 URL 和拼音索引误判为命中。
  const paletteFilter = useCallback((value: string, search: string, keywords?: string[]) => {
    const needle = search.trim().toLowerCase()
    if (!needle) return 1
    const candidates = [value, ...(keywords ?? [])].map((item) => item.toLowerCase())
    if (!candidates.some((item) => item.includes(needle))) return 0
    return value.toLowerCase().includes(needle) ? 1 : 0.5
  }, [])

  useEffect(() => {
    if (!open || pinyin) return
    void import('pinyin-pro').then((module) => setPinyin(() => module.pinyin)).catch(() => {})
  }, [open, pinyin])

  useEffect(() => {
    if (pinyin) return
    const trigger = document.querySelector('[aria-keyshortcuts="Meta+K Control+K"]')
    if (!trigger) return
    let done = false
    const load = () => {
      if (done) return
      done = true
      void import('pinyin-pro').then((module) => setPinyin(() => module.pinyin)).catch(() => {})
    }
    trigger.addEventListener('pointerenter', load, { once: true, passive: true })
    trigger.addEventListener('focus', load, { once: true, passive: true })
    return () => {
      trigger.removeEventListener('pointerenter', load)
      trigger.removeEventListener('focus', load)
    }
  }, [pinyin])

  function changeOpen(next: boolean) {
    if (!next) setQuery('')
    onOpenChange(next)
  }

  function run(action: () => void) {
    changeOpen(false)
    action()
  }

  function go(to: RouteTarget) {
    run(() => void navigate({ to }))
  }

  function openTag(tag: Tag) {
    window.open(tag.url, '_blank', 'noopener,noreferrer')
    changeOpen(false)
  }

  function openLink(link: PublicLink) {
    const values = mergedValues(link)
    if (missingRequired(link, values).length) {
      deferredSelection.current = { type: 'parameters', link }
      changeOpen(false)
      return
    }
    recordVisit(link.id)
    window.open(fillTemplate(link.url, values), '_blank', 'noopener,noreferrer')
    changeOpen(false)
  }

  function renderResult(link: PublicLink) {
    const result = searchIndex.get(link.id)
    return (
      <CommandItem key={link.id} className="workspace-palette-link" value={`${link.name} #${link.id}`} keywords={result?.keywords} onSelect={() => openLink(link)}>
        <AppIcon name={link.name} icon={link.icon} url={link.url} linkFallback className="size-10 rounded-lg text-sm" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="min-w-0 truncate font-medium">{link.name}</span>
            <LinkLabel label={link.label} color={link.labelColor} />
          </span>
          <span className="mt-0.5 block truncate text-[.8125rem] text-muted-foreground">{result?.categoryName} · {link.description || hostnameOf(link.url)}</span>
        </span>
        <CommandShortcut aria-hidden className="workspace-palette-link-arrow"><ArrowUpRight /></CommandShortcut>
      </CommandItem>
    )
  }

  return (
    <>
      <CommandDialog
        open={open}
        onOpenChange={changeOpen}
        onOpenAutoFocus={() => {
          previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          const selection = deferredSelection.current
          deferredSelection.current = null
          if (selection?.type === 'parameters') {
            setParamsLink(selection.link)
          } else if (selection?.type === 'appearance') {
            openPanel(previousFocus.current)
          } else {
            previousFocus.current?.focus()
          }
          setQuery('')
        }}
        className="workspace-palette"
        overlayClassName="bg-black/20 supports-backdrop-filter:backdrop-blur-[2px]"
        title="全局搜索"
        description="搜索链接、前往页面或执行快捷操作"
        filter={paletteFilter}
      >
        <div className="workspace-palette-field">
          <CommandInput value={query} onValueChange={setQuery} aria-label="搜索链接、项目或命令" placeholder="搜索链接、项目或命令" autoComplete="off" />
          <Button type="button" variant="ghost" size="icon" className="workspace-palette-dismiss" aria-label="关闭搜索" onClick={() => changeOpen(false)}>
            <X aria-hidden />
          </Button>
        </div>
        {environmentLabel && <p className="workspace-palette-filter">链接环境 · {environmentLabel}</p>}
        <CommandList className="workspace-palette-results">
          <CommandEmpty className="workspace-palette-empty">没有匹配的链接或命令</CommandEmpty>
          {suggestedLinks.length > 0 && (
            <CommandGroup heading={recentLinks.length > 0 ? '最近访问' : '链接目录'}>{suggestedLinks.map(renderResult)}</CommandGroup>
          )}
          {tags.length > 0 && (
            <CommandGroup heading="常用入口">
              {tags.map((tag) => (
                <CommandItem
                  key={`tag-${tag.id}`}
                  className="workspace-palette-link"
                  value={`${tag.name} ${tag.url} 标签 常用入口`}
                  onSelect={() => openTag(tag)}
                >
                  <AppIcon name={tag.name} icon={tag.icon || 'favicon'} url={tag.url} linkFallback className="size-10 rounded-lg text-sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{tag.name}</span>
                    <span className="mt-0.5 block truncate text-[.8125rem] text-muted-foreground">{hostnameOf(tag.url)}</span>
                  </span>
                  <CommandShortcut aria-hidden className="workspace-palette-link-arrow"><ArrowUpRight /></CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {hasQuery && categories.filter(({ links }) => links.length > 0).map((category) => (
            <CommandGroup key={category.id} value={`category-${category.id}`} heading={category.name}>
              {groupEnvironmentVariants(category.links).map(renderResult)}
            </CommandGroup>
          ))}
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
              <CommandItem value="随机收藏 随便看看 random favorite" onSelect={() => {
                const link = randomLink(favoriteLinks)
                if (link) openLink(link)
              }}>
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
            <CommandItem value="外观 主题 设置 appearance theme" onSelect={() => {
              deferredSelection.current = { type: 'appearance' }
              changeOpen(false)
            }}>
              <Palette />
              打开外观设置
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="页面">
            <CommandItem value="首页 导航 home" onSelect={() => run(onHome)}>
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
        </CommandList>
        <div className="workspace-palette-footer">
          <span><kbd>↑</kbd> <kbd>↓</kbd> 选择</span>
          <span><kbd>↵</kbd> 打开</span>
          <span className="ms-auto"><kbd>Esc</kbd> 关闭</span>
        </div>
      </CommandDialog>
      {paramsLink && (
        <ParamDialog
          link={paramsLink}
          open
          onOpenChange={(next) => { if (!next) setParamsLink(null) }}
          restoreFocus={() => previousFocus.current?.focus()}
        />
      )}
    </>
  )
}
