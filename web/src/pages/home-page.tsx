import { useQuery } from '@tanstack/react-query'
import { Solar } from 'lunar-javascript'
import { ArrowUpRight, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { CommandPalette, useCommandPalette } from '@/components/command-palette'
import { AppIcon } from '@/components/site-icon'
import { SiteHeader, useModLabel } from '@/components/site-header'
import { TagStrip } from '@/components/tag-strip'
import { ToolsDialog } from '@/components/tools-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, getToken } from '@/lib/api'
import { hostnameOf } from '@/lib/format'
import { queryKeys } from '@/lib/query'
import type { CalendarEvent, FeedItem, PublicCategory } from '@/lib/types'
import { cn } from '@/lib/utils'

type Scope = 'all' | 'public' | 'mine'

function greeting(name?: string) {
  const hour = new Date().getHours()
  const hello = hour < 11 ? '早上好' : hour < 18 ? '下午好' : '晚上好'
  return name ? `${hello}，${name}` : hello
}

function todayLabel() {
  const now = new Date()
  const lunar = Solar.fromYmd(now.getFullYear(), now.getMonth() + 1, now.getDate()).getLunar()
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()]
  return {
    solar: `${now.getMonth() + 1}月${now.getDate()}日 星期${week}`,
    lunar: `农历${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    iso: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  }
}

function eventOn(event: CalendarEvent, year: number, month: number, day: number, iso: string) {
  if (event.repeatYearly || event.kind === 'birthday') {
    if (event.calendar === 'lunar') {
      const lunar = Solar.fromYmd(year, month, day).getLunar()
      return Math.abs(lunar.getMonth()) === event.month && lunar.getDay() === event.day
    }
    return event.month === month && event.day === day
  }
  return event.eventDate === iso
}

export function HomePage() {
  const palette = useCommandPalette()
  const [toolsOpen, setToolsOpen] = useState(false)
  const mod = useModLabel()
  const loggedIn = !!getToken()
  const tags = useQuery({ queryKey: ['tags', loggedIn], queryFn: api.tags })
  const quote = useQuery({ queryKey: ['quote'], queryFn: api.quote })
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })
  const today = todayLabel()
  const calendar = useQuery({
    queryKey: ['calendar', today.year, loggedIn],
    queryFn: () => api.calendar(today.year),
  })
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<Scope>('all')
  const [activeId, setActiveId] = useState<number | null>(null)
  const navigation = useQuery({
    queryKey: queryKeys.navigation,
    queryFn: api.navigation,
  })

  const categories = navigation.data ?? []
  const needle = query.trim().toLowerCase()
  const visible = useMemo(() => {
    return categories
      .map((category) => ({
        ...category,
        links: category.links.filter((link) => {
          if (scope === 'public' && link.ownerId != null) return false
          if (scope === 'mine' && link.ownerId == null) return false
          if (!needle) return true
          return [category.name, link.name, link.description, link.url, hostnameOf(link.url)]
            .join(' ')
            .toLowerCase()
            .includes(needle)
        }),
      }))
      .filter((category) => {
        if (scope === 'public' && category.ownerId != null) return false
        if (scope === 'mine' && category.ownerId == null && category.links.length === 0) return false
        return needle ? category.links.length > 0 : true
      })
  }, [categories, needle, scope])

  const linkCount = categories.reduce((sum, category) => sum + category.links.length, 0)
  const todayEvents = (calendar.data?.events ?? []).filter((event) =>
    eventOn(event, today.year, today.month, today.day, today.iso),
  )
  const todayHoliday = (calendar.data?.items ?? []).filter((item) => item.date === today.iso)

  useEffect(() => {
    if (!visible.length) return
    const nodes = visible
      .map((category) => document.getElementById(`cat-${category.id}`))
      .filter((node): node is HTMLElement => node !== null)
    if (!nodes.length) return
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        const id = hit?.target.id.replace('cat-', '')
        if (id) setActiveId(Number(id))
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0.1, 0.4, 1] },
    )
    for (const node of nodes) observer.observe(node)
    return () => observer.disconnect()
  }, [visible])

  function jumpTo(id: number) {
    setActiveId(id)
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const publicCategories = visible.filter((category) => category.ownerId == null)
  const mineCategories = visible.filter((category) => category.ownerId != null)

  return (
    <div className="relative min-h-svh">
      <div className="bg-dots pointer-events-none fixed inset-0 opacity-80" />
      <SiteHeader onSearch={() => palette.setOpen(true)} onTools={() => setToolsOpen(true)} />
      <TagStrip tags={tags.data ?? []} />

      <main id="top" className="relative mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-[14rem_minmax(0,1fr)] md:py-10">
        <aside className="hidden md:block">
          <nav className="sticky top-24 space-y-4" aria-label="分类">
            <SideGroup label="公共" categories={publicCategories} activeId={activeId} onJump={jumpTo} />
            {loggedIn && <SideGroup label="我的" categories={mineCategories} activeId={activeId} onJump={jumpTo} mine />}
          </nav>
        </aside>

        <div className="min-w-0">
          <section className="mb-8 max-w-2xl">
            <p className="text-sm text-muted-foreground">
              {today.solar}
              <span className="mx-2 text-border">·</span>
              {today.lunar}
            </p>
            <h1 className="font-heading mt-2 text-4xl leading-tight text-balance sm:text-5xl">
              {greeting(me.data?.username)}
            </h1>
            <p className="mt-2 text-muted-foreground">把常去的地方，放在顺手的位置。</p>
            <TodayLine events={todayEvents} holidays={todayHoliday} />
            {quote.data && (
              <blockquote className="mt-5 border-l-2 border-primary/50 pl-4">
                <p className="font-heading text-xl leading-snug">{quote.data.text}</p>
                {quote.data.from && <footer className="mt-1 text-sm text-muted-foreground">{quote.data.from}</footer>}
              </blockquote>
            )}
            <div className="relative mt-6">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="在页面里过滤，或按快捷键打开命令面板"
                className="h-11 rounded-full bg-card pr-16 pl-9 shadow-sm"
                aria-label="过滤链接"
              />
              <button
                type="button"
                onClick={() => palette.setOpen(true)}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full border bg-muted px-2 py-1 text-[11px] text-muted-foreground"
              >
                {mod}K
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>
                {categories.length} 个分类 · {linkCount} 个链接
              </span>
              {loggedIn && (
                <div className="ml-auto flex rounded-full border bg-card p-0.5">
                  {(
                    [
                      ['all', '全部'],
                      ['public', '公共'],
                      ['mine', '我的'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setScope(id)}
                      className={cn(
                        'rounded-full px-3 py-1 text-xs',
                        scope === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {visible.length > 0 && (
            <div className="sticky top-14 z-30 -mx-4 mb-6 flex gap-2 overflow-x-auto border-b bg-background/90 px-4 py-2 backdrop-blur md:hidden">
              {visible.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => jumpTo(category.id)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-sm',
                    activeId === category.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
                  )}
                >
                  <AppIcon name={category.name} icon={category.icon} className="size-5 rounded-md bg-transparent p-0 text-xs" />
                  {category.name}
                </button>
              ))}
            </div>
          )}

          {navigation.isLoading && (
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className="h-28 rounded-2xl" />
              ))}
            </div>
          )}

          {navigation.isError && (
            <div className="rounded-2xl border bg-card p-6">
              <p className="font-medium">导航没有加载出来</p>
              <p className="mt-1 text-sm text-muted-foreground">{(navigation.error as Error).message}</p>
              <Button className="mt-4" variant="outline" onClick={() => navigation.refetch()}>
                重试
              </Button>
            </div>
          )}

          {!navigation.isLoading && !navigation.isError && visible.length === 0 && (
            <div className="rounded-2xl border border-dashed bg-card/70 p-8 text-center">
              <p className="font-heading text-2xl">{needle || scope !== 'all' ? '没有匹配的链接' : '这里还是空的'}</p>
              <p className="mt-2 text-sm text-muted-foreground">换个词，或者改一下上面的范围。</p>
              {(query || scope !== 'all') && (
                <Button
                  className="mt-4"
                  variant="outline"
                  onClick={() => {
                    setQuery('')
                    setScope('all')
                  }}
                >
                  清空
                </Button>
              )}
            </div>
          )}

          <div className="space-y-10">
            {visible.map((category) => (
              <section key={category.id} id={`cat-${category.id}`} className="scroll-mt-28">
                <div className="mb-3 flex items-end justify-between gap-3">
                  <h2 className="font-heading flex items-center gap-2 text-3xl">
                    <AppIcon name={category.name} icon={category.icon} className="size-9 rounded-xl text-base" />
                    {category.name}
                    {category.ownerId != null && <Badge variant="secondary">我的</Badge>}
                  </h2>
                  <span className="text-xs text-muted-foreground">{category.links.length}</span>
                </div>
                {category.links.length === 0 ? (
                  <p className="text-sm text-muted-foreground">这个分类还没有启用的链接。</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {category.links.map((link) => (
                      <a
                        key={link.id}
                        href={link.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="group relative flex gap-3 overflow-hidden rounded-2xl border bg-card p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                      >
                        <span className="absolute inset-x-6 top-0 h-px bg-primary/0 transition group-hover:bg-primary/70" />
                        <AppIcon name={link.name} icon={link.icon} url={link.url} />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1">
                            <span className="truncate font-medium">{link.name}</span>
                            {link.ownerId != null && (
                              <Badge variant="outline" className="h-4 px-1 text-[10px]">
                                我的
                              </Badge>
                            )}
                            <ArrowUpRight className="size-4 shrink-0 opacity-0 transition group-hover:opacity-70" />
                          </span>
                          <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">
                            {link.description || '没有描述'}
                          </span>
                          <span className="mt-2 block truncate text-xs text-muted-foreground/80">{hostnameOf(link.url)}</span>
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      </main>
      <CommandPalette open={palette.open} onOpenChange={palette.setOpen} categories={categories} />
      <ToolsDialog open={toolsOpen} onOpenChange={setToolsOpen} />
    </div>
  )
}

function SideGroup({
  label,
  categories,
  activeId,
  onJump,
  mine = false,
}: {
  label: string
  categories: PublicCategory[]
  activeId: number | null
  onJump: (id: number) => void
  mine?: boolean
}) {
  if (!categories.length) return null
  return (
    <div>
      <p className="mb-1 px-3 text-[11px] tracking-wide text-muted-foreground">{label}</p>
      <div className="space-y-1">
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => onJump(category.id)}
            className={cn(
              'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition',
              activeId === category.id
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-card hover:text-foreground',
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <AppIcon
                name={category.name}
                icon={category.icon}
                className="size-5 rounded-md bg-transparent p-0 text-[11px]"
              />
              <span className="truncate">{category.name}</span>
              {mine && <Badge variant="secondary">我的</Badge>}
            </span>
            <span className="text-xs opacity-70">{category.links.length}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function TodayLine({ events, holidays }: { events: CalendarEvent[]; holidays: FeedItem[] }) {
  const bits = [
    ...holidays.map((item) => (item.isOff === false ? `${item.title} · 班` : `${item.title} · 休`)),
    ...events.map((event) => event.title),
  ]
  if (!bits.length) {
    return <p className="mt-3 text-sm text-muted-foreground">今天没有记下的日程。</p>
  }
  return (
    <p className="mt-3 text-sm">
      <span className="text-muted-foreground">今天 · </span>
      {bits.join('、')}
    </p>
  )
}
