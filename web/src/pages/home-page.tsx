import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'

import { CommandPalette } from '@/components/command-palette'
import { CountdownStrip } from '@/components/countdown-strip'
import { HomeWidgets } from '@/components/home-widgets'
import { LinkCard } from '@/components/link-card'
import { AppIcon } from '@/components/site-icon'
import { SiteHeader } from '@/components/site-header'
import { TagStrip } from '@/components/tag-strip'
import { ToolsDialog } from '@/components/tools-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { api, getToken } from '@/lib/api'
import { isHttpUrl } from '@/lib/format'
import { lunarLabel } from '@/lib/lunar'
import { invalidateNavigation, queryClient, queryKeys } from '@/lib/query'
import { useCommandPalette } from '@/lib/use-command-palette'
import type { PublicCategory, PublicLink } from '@/lib/types'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

type Scope = 'all' | 'public' | 'mine' | 'saved'
type SortMode = 'default' | 'name'

function greeting(name?: string) {
  const hour = new Date().getHours()
  const hello = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
  return name ? `${hello}，${name}` : hello
}

function todayLabel() {
  const now = new Date()
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()]
  return {
    solar: `${now.getMonth() + 1}月${now.getDate()}日 星期${week}`,
    lunar: '',
  }
}

export function HomePage() {
  const palette = useCommandPalette()
  const [toolsOpen, setToolsOpen] = useState(false)
  const loggedIn = !!getToken()
  const tags = useQuery({ queryKey: queryKeys.tags(loggedIn), queryFn: api.tags })
  const quote = useQuery({ queryKey: queryKeys.quote, queryFn: api.quote })
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })
  const [today] = useState(todayLabel)
  const [todayLunar, setTodayLunar] = useState('')
  useEffect(() => {
    let cancelled = false
    const now = new Date()
    void lunarLabel(now.getFullYear(), now.getMonth() + 1, now.getDate()).then((lunar) => {
      if (!cancelled) setTodayLunar(lunar)
    })
    return () => {
      cancelled = true
    }
  }, [])
  const navigation = useQuery({
    queryKey: queryKeys.navigation,
    queryFn: api.navigation,
  })
  const [scope, setScope] = useState<Scope>('all')
  const [sortMode, setSortMode] = useState<SortMode>('default')
  const [currentEnv, setCurrentEnv] = useState(() => localStorage.getItem('nav.currentEnv') || '')
  const [editing, setEditing] = useState<(PublicLink & { categoryId: number }) | null>(null)
  const favorites = useQuery({ queryKey: queryKeys.favorites, queryFn: api.favorites, enabled: loggedIn })
  const favoriteIds = useMemo(() => new Set(favorites.data?.ids ?? []), [favorites.data])
  useEffect(() => {
    if (!loggedIn) return
    void api.currentEnv().then((data) => {
      setCurrentEnv(data.name || '')
      localStorage.setItem('nav.currentEnv', data.name || '')
    }).catch(() => {})
  }, [loggedIn])
  function chooseEnv(name: string) {
    setCurrentEnv(name)
    localStorage.setItem('nav.currentEnv', name)
    if (loggedIn) void api.setCurrentEnv(name).catch((error: Error) => toast.error(error.message))
  }
  const [activeId, setActiveId] = useState<number | null>(null)
  const [offset, setOffset] = useState(96)
  const stackRef = useRef<HTMLDivElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const lockRef = useRef(false)
  const pickRef = useRef<() => void>(() => {})

  const categories = useMemo(() => navigation.data ?? [], [navigation.data])
  const envOptions = useMemo(() => {
    const names = new Set<string>()
    for (const category of categories) for (const link of category.links) for (const env of link.envs ?? []) names.add(env.name)
    return [...names]
  }, [categories])
  const activeEnv = navigation.isSuccess && envOptions.includes(currentEnv) ? currentEnv : ''
  useEffect(() => {
    if (!navigation.isSuccess || !currentEnv || envOptions.includes(currentEnv)) return
    localStorage.removeItem('nav.currentEnv')
    if (loggedIn) void api.setCurrentEnv('').catch(() => {})
  }, [currentEnv, envOptions, loggedIn, navigation.isSuccess])
  const ordered = useMemo(() => {
    const prepared = categories
      .map((category) => ({
        ...category,
        links: category.links.filter((link) => {
          if (scope === 'saved') return favoriteIds.has(link.id)
          if (scope === 'public') return link.ownerId == null
          if (scope === 'mine') return link.ownerId != null
          return true
        }),
      }))
      .filter((category) => {
        if (scope === 'saved') return category.links.length > 0
        if (scope === 'public') return category.ownerId == null
        if (scope === 'mine') return category.ownerId != null || category.links.length > 0
        return true
      })
    const mine = prepared.filter((category) => category.ownerId != null)
    const shared = prepared.filter((category) => category.ownerId == null)
    return loggedIn ? [...mine, ...shared] : shared
  }, [categories, favoriteIds, loggedIn, scope])
  const linkCount = ordered.reduce((sum, category) => sum + category.links.length, 0)
  const activeCategoryId = ordered.some((category) => category.id === activeId)
    ? activeId
    : (ordered[0]?.id ?? null)

  useEffect(() => {
    const node = stackRef.current
    if (!node) return
    const measure = () => setOffset(Math.ceil(node.getBoundingClientRect().height))
    const frame = window.requestAnimationFrame(measure)
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [tags.data, quote.data, me.data])

  useEffect(() => {
    const list = ordered
    if (!list.length) return
    const nodes = list
      .map((category) => document.getElementById(`cat-${category.id}`))
      .filter((node): node is HTMLElement => node !== null)
    if (!nodes.length) return

    const intersecting = new Set<number>()
    const pick = () => {
      if (lockRef.current) return
      const doc = document.documentElement
      const canScroll = doc.scrollHeight > window.innerHeight + 8
      const atBottom = canScroll && window.innerHeight + window.scrollY >= doc.scrollHeight - 2
      if (atBottom) {
        setActiveId(list[list.length - 1].id)
        return
      }
      const next = list.find((category) => intersecting.has(category.id))
      if (next) setActiveId(next.id)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = Number(entry.target.id.replace('cat-', ''))
          if (entry.isIntersecting) intersecting.add(id)
          else intersecting.delete(id)
        }
        pick()
      },
      {
        root: null,
        rootMargin: `-${Math.max(offset - 12, 0)}px 0px -55% 0px`,
        threshold: [0, 0.01, 0.15, 0.4, 1],
      },
    )
    for (const node of nodes) observer.observe(node)

    const onScroll = () => pick()
    pickRef.current = pick
    window.addEventListener('scroll', onScroll, { passive: true })
    pick()
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
    }
  }, [ordered, offset])

  useEffect(() => {
    if (activeCategoryId == null || lockRef.current) return
    const nav = sidebarRef.current
    const button = nav?.querySelector<HTMLElement>(`[data-cat="${activeCategoryId}"]`)
    if (!nav || !button) return
    const top = button.offsetTop
    const bottom = top + button.offsetHeight
    if (top < nav.scrollTop + 8 || bottom > nav.scrollTop + nav.clientHeight - 8) {
      nav.scrollTo({ top: Math.max(top - nav.clientHeight / 3, 0), behavior: 'smooth' })
    }
  }, [activeCategoryId])

  function jumpTo(id: number) {
    setActiveId(id)
    lockRef.current = true
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    let timer = 0
    const unlock = () => {
      window.clearTimeout(timer)
      window.removeEventListener('scroll', bump)
      window.removeEventListener('scrollend', unlock)
      lockRef.current = false
      pickRef.current()
    }
    const bump = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(unlock, 500)
    }
    window.addEventListener('scroll', bump, { passive: true })
    window.addEventListener('scrollend', unlock)
    timer = window.setTimeout(unlock, 500)
  }

  const mineCategories = ordered.filter((category) => category.ownerId != null)
  const publicCategories = ordered.filter((category) => category.ownerId == null)
  const contextMeta = [
    greeting(me.data?.displayName || me.data?.username),
    today.solar,
    todayLunar,
  ]
    .filter(Boolean)
    .join(' · ')
  const quoteLine = quote.data
    ? `「${quote.data.text}」${quote.data.from ? ` — ${quote.data.from}` : ''}`
    : ''

  return (
    <div className="relative min-h-svh">
      <div ref={stackRef} className="sticky top-0 z-40 border-b border-border/70 bg-background/75 backdrop-blur-xl">
        <SiteHeader onSearch={() => palette.setOpen(true)} onTools={() => setToolsOpen(true)} />
        <div className="mx-auto flex min-h-8 max-w-[100rem] items-center gap-3 px-3 py-1 md:px-5">
          <div className="min-w-0 flex-1">
            <TagStrip tags={tags.data ?? []} bare />
          </div>
          <div className="hidden max-w-[52%] shrink-0 flex-col items-end gap-0.5 text-right text-[11px] leading-4 text-muted-foreground md:flex">
            <p className="w-full truncate" title={contextMeta}>{contextMeta}</p>
            {quoteLine && (
              <p className="line-clamp-2 w-full text-foreground/70" title={quoteLine}>
                {quoteLine}
              </p>
            )}
          </div>
        </div>
        {ordered.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto border-t px-3 py-1.5 md:hidden">
            {ordered.map((category) => (
              <button
                key={category.id}
                type="button"
                data-cat={category.id}
                data-active={activeCategoryId === category.id ? 'true' : 'false'}
                onClick={() => jumpTo(category.id)}
                className={cn(
                  'inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs',
                  activeCategoryId === category.id ? 'border-transparent bg-primary/12 text-primary' : 'border-transparent bg-muted/70 text-muted-foreground',
                )}
              >
                <AppIcon name={category.name} icon={category.icon} className="size-4 rounded bg-transparent p-0 text-[10px]" />
                {category.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <main className="relative mx-auto grid max-w-[100rem] gap-6 px-3 py-4 md:grid-cols-[12.5rem_minmax(0,1fr)] md:px-5">
        <aside className="hidden md:block">
          <nav
            ref={sidebarRef}
            className="sticky overflow-y-auto pr-1"
            style={{ top: offset, maxHeight: `calc(100vh - ${offset}px - 12px)` }}
            aria-label="分类"
          >
            {loggedIn && (
              <button
                type="button"
                onClick={() => setScope(scope === 'saved' ? 'all' : 'saved')}
                className={cn(
                  'mb-2 flex h-8 w-full items-center justify-between rounded-md px-2.5 text-left text-sm',
                  scope === 'saved' ? 'bg-primary/12 font-medium text-primary' : 'text-muted-foreground hover:bg-muted',
                )}
              >
                收藏
                <span className="text-[11px] tabular-nums opacity-70">{favoriteIds.size}</span>
              </button>
            )}
            {loggedIn && (
              <SideGroup label="我的" categories={mineCategories} activeId={scope === 'saved' ? null : activeCategoryId} onJump={jumpTo} />
            )}
            {loggedIn && mineCategories.length > 0 && publicCategories.length > 0 && <div className="my-2 border-t" />}
            <SideGroup label="公共" categories={publicCategories} activeId={scope === 'saved' ? null : activeCategoryId} onJump={jumpTo} />
          </nav>
        </aside>

        <div className="min-w-0">
          <CountdownStrip />
          <HomeWidgets currentEnv={activeEnv} />
          <div className="mb-3 flex items-center gap-2">
            <p className="text-xs text-muted-foreground">
              {ordered.length} 个分类 · {linkCount} 个链接
            </p>
            <Select value={activeEnv || '__default'} onValueChange={(value) => chooseEnv(value === '__default' ? '' : value)}>
              <SelectTrigger className="h-7 w-28" aria-label="当前环境">
                <SelectValue placeholder="当前环境" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__default">全部默认</SelectItem>
                {envOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={sortMode} onValueChange={(value) => setSortMode(value as SortMode)}>
              <SelectTrigger className="ml-auto h-7 w-28" aria-label="排序">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">默认排序</SelectItem>
                <SelectItem value="name">按名称</SelectItem>
              </SelectContent>
            </Select>
            {loggedIn && (
              <div className="flex rounded-full bg-muted p-0.5">
                {(
                  [
                    ['all', '全部'],
                    ['public', '公共'],
                    ['mine', '我的'],
                    ['saved', '收藏'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setScope(id)}
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-xs',
                      scope === id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {navigation.isLoading && (
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="h-14 rounded-lg" />
              ))}
            </div>
          )}

          {navigation.isError && (
            <div className="rounded-xl border bg-card p-5">
              <p className="font-medium">导航没有加载出来</p>
              <p className="mt-1 text-sm text-muted-foreground">{(navigation.error as Error).message}</p>
              <Button className="mt-4" variant="outline" onClick={() => navigation.refetch()}>
                重试
              </Button>
            </div>
          )}

          {!navigation.isLoading && !navigation.isError && ordered.length === 0 && (
            <div className="rounded-xl border border-dashed bg-card/70 p-8 text-center">
              <p className="font-medium">{scope === 'all' ? '这里还是空的' : '这个范围里没有分类'}</p>
              {scope !== 'all' && (
                <Button className="mt-3" variant="outline" size="sm" onClick={() => setScope('all')}>
                  看全部
                </Button>
              )}
            </div>
          )}

          <div className="space-y-7">
            {ordered.map((category) => (
              <section
                key={category.id}
                id={`cat-${category.id}`}
                style={{ scrollMarginTop: offset + 8 }}
              >
                <h2 className="mb-2.5 flex items-center gap-2 text-base font-semibold tracking-tight">
                  <AppIcon name={category.name} icon={category.icon} className="size-5 rounded-md text-[11px]" />
                  {category.name}
                  {category.ownerId != null && (
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                      我的
                    </Badge>
                  )}
                  <span className="ml-auto text-xs font-normal text-muted-foreground">{category.links.length}</span>
                </h2>
                {category.links.length === 0 ? (
                  <p className="text-sm text-muted-foreground">这个分类还没有启用的链接。</p>
                ) : (
                  <div className="nav-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1600px]:grid-cols-5">
                    {sortedLinks(category.links, sortMode).map((link) => (
                      <LinkCard
                        key={link.id}
                        link={link}
                        currentEnv={activeEnv}
                        favorited={favoriteIds.has(link.id)}
                        owned={me.data != null && link.ownerId === me.data.id}
                        onToggleFavorite={() => {
                          const run = favoriteIds.has(link.id) ? api.removeFavorite(link.id) : api.addFavorite(link.id)
                          void run
                            .then(() => Promise.all([
                              queryClient.invalidateQueries({ queryKey: queryKeys.favorites }),
                              queryClient.invalidateQueries({ queryKey: queryKeys.widgetData }),
                            ]))
                            .catch((error: Error) => toast.error(error.message))
                        }}
                        onEdit={() => setEditing({ ...link, categoryId: category.id })}
                      />
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
          <div style={{ height: `calc(100vh - ${offset}px)` }} aria-hidden />
        </div>
      </main>
      {editing && (
        <OwnedLinkDialog
          key={editing.id}
          link={editing}
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
      <CommandPalette
        open={palette.open}
        onOpenChange={palette.setOpen}
        categories={categories}
        currentEnv={activeEnv}
      />
      <ToolsDialog open={toolsOpen} onOpenChange={setToolsOpen} />
    </div>
  )
}

function sortedLinks<T extends { name: string; sort: number }>(links: T[], sortMode: SortMode) {
  if (sortMode === 'name') return [...links].sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  return [...links].sort((a, b) => a.sort - b.sort)
}

function OwnedLinkDialog({
  link,
  onOpenChange,
}: {
  link: PublicLink & { categoryId: number }
  onOpenChange: (open: boolean) => void
}) {
  const [name, setName] = useState(link.name)
  const [url, setUrl] = useState(link.url)
  const [description, setDescription] = useState(link.description)
  const save = useMutation({
    mutationFn: () => {
      if (!isHttpUrl(url)) throw new Error('请填写以 http:// 或 https:// 开头的链接')
      return api.updateMyLink(link.id, {
        categoryId: link.categoryId,
        name,
        url,
        description,
        icon: link.icon,
        enabled: true,
      })
    },
    onSuccess: async () => {
      toast.success('已保存')
      onOpenChange(false)
      await invalidateNavigation()
    },
    onError: (error: Error) => toast.error(error.message),
  })
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>编辑链接</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <Input value={name} onChange={(event) => setName(event.target.value)} aria-label="名称" />
          <Input value={url} onChange={(event) => setUrl(event.target.value)} aria-label="链接" />
          <Textarea value={description} onChange={(event) => setDescription(event.target.value)} aria-label="描述" rows={2} />
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function SideGroup({
  label,
  categories,
  activeId,
  onJump,
}: {
  label: string
  categories: PublicCategory[]
  activeId: number | null
  onJump: (id: number) => void
}) {
  if (!categories.length) return null
  return (
    <div>
      <p className="px-2.5 py-1 text-[11px] tracking-wide text-muted-foreground">{label}</p>
      <div className="space-y-0.5">
        {categories.map((category) => {
          const active = activeId === category.id
          return (
            <button
              key={category.id}
              type="button"
              data-cat={category.id}
              data-active={active ? 'true' : 'false'}
              onClick={() => onJump(category.id)}
              className={cn(
                'flex h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 text-left text-sm',
                active ? 'bg-primary/12 font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <AppIcon name={category.name} icon={category.icon} className="size-4 rounded bg-transparent p-0 text-[10px]" />
                <span className="truncate">{category.name}</span>
              </span>
              <span className="text-[11px] tabular-nums opacity-70">{category.links.length}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
