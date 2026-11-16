import { useQuery } from '@tanstack/react-query'
import { Solar } from 'lunar-javascript'
import { useEffect, useMemo, useRef, useState } from 'react'

import { CommandPalette, useCommandPalette } from '@/components/command-palette'
import { AppIcon } from '@/components/site-icon'
import { SiteHeader } from '@/components/site-header'
import { TagStrip } from '@/components/tag-strip'
import { ToolsDialog } from '@/components/tools-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, getToken } from '@/lib/api'
import { hostnameOf } from '@/lib/format'
import { queryKeys } from '@/lib/query'
import type { PublicCategory } from '@/lib/types'
import { cn } from '@/lib/utils'

type Scope = 'all' | 'public' | 'mine'

function greeting(name?: string) {
  const hour = new Date().getHours()
  const hello = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
  return name ? `${hello}，${name}` : hello
}

function todayLabel() {
  const now = new Date()
  const lunar = Solar.fromYmd(now.getFullYear(), now.getMonth() + 1, now.getDate()).getLunar()
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()]
  return {
    solar: `${now.getMonth() + 1}月${now.getDate()}日 星期${week}`,
    lunar: `农历${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
  }
}

export function HomePage() {
  const palette = useCommandPalette()
  const [toolsOpen, setToolsOpen] = useState(false)
  const loggedIn = !!getToken()
  const tags = useQuery({ queryKey: ['tags', loggedIn], queryFn: api.tags })
  const quote = useQuery({ queryKey: ['quote'], queryFn: api.quote })
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me, enabled: loggedIn })
  const today = todayLabel()
  const navigation = useQuery({
    queryKey: queryKeys.navigation,
    queryFn: api.navigation,
  })
  const [scope, setScope] = useState<Scope>('all')
  const [activeId, setActiveId] = useState<number | null>(null)
  const [offset, setOffset] = useState(96)
  const stackRef = useRef<HTMLDivElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const lockRef = useRef(false)
  const pickRef = useRef<() => void>(() => {})

  const categories = navigation.data ?? []
  const ordered = useMemo(() => {
    const prepared = categories
      .map((category) => ({
        ...category,
        links: category.links.filter((link) => {
          if (scope === 'public') return link.ownerId == null
          if (scope === 'mine') return link.ownerId != null
          return true
        }),
      }))
      .filter((category) => {
        if (scope === 'public') return category.ownerId == null
        if (scope === 'mine') return category.ownerId != null || category.links.length > 0
        return true
      })
    const mine = prepared.filter((category) => category.ownerId != null)
    const shared = prepared.filter((category) => category.ownerId == null)
    return loggedIn ? [...mine, ...shared] : shared
  }, [categories, loggedIn, scope])
  const linkCount = ordered.reduce((sum, category) => sum + category.links.length, 0)

  useEffect(() => {
    const node = stackRef.current
    if (!node) return
    const measure = () => setOffset(Math.ceil(node.getBoundingClientRect().height))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [tags.data, quote.data, me.data])

  useEffect(() => {
    setActiveId((current) => (ordered.some((category) => category.id === current) ? current : (ordered[0]?.id ?? null)))
  }, [ordered])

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
    if (activeId == null || lockRef.current) return
    const nav = sidebarRef.current
    const button = nav?.querySelector<HTMLElement>(`[data-cat="${activeId}"]`)
    if (!nav || !button) return
    const top = button.offsetTop
    const bottom = top + button.offsetHeight
    if (top < nav.scrollTop + 8 || bottom > nav.scrollTop + nav.clientHeight - 8) {
      nav.scrollTo({ top: Math.max(top - nav.clientHeight / 3, 0), behavior: 'smooth' })
    }
  }, [activeId])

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
  const meta = [greeting(me.data?.username), today.solar, today.lunar, quote.data?.text].filter(Boolean).join(' · ')

  return (
    <div className="relative min-h-svh">
      <div ref={stackRef} className="sticky top-0 z-40 border-b border-border/70 bg-background/75 backdrop-blur-xl">
        <SiteHeader onSearch={() => palette.setOpen(true)} onTools={() => setToolsOpen(true)} />
        <div className="mx-auto flex h-8 max-w-[100rem] items-center gap-3 px-3 md:px-5">
          <div className="min-w-0 flex-1">
            <TagStrip tags={tags.data ?? []} bare />
          </div>
          <p className="hidden max-w-[34%] shrink-0 truncate text-xs text-muted-foreground md:block" title={meta}>
            {meta}
          </p>
        </div>
        {ordered.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto border-t px-3 py-1.5 md:hidden">
            {ordered.map((category) => (
              <button
                key={category.id}
                type="button"
                data-cat={category.id}
                data-active={activeId === category.id ? 'true' : 'false'}
                onClick={() => jumpTo(category.id)}
                className={cn(
                  'inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs',
                  activeId === category.id ? 'border-transparent bg-primary/12 text-primary' : 'border-transparent bg-muted/70 text-muted-foreground',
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
              <SideGroup label="我的" categories={mineCategories} activeId={activeId} onJump={jumpTo} />
            )}
            {loggedIn && mineCategories.length > 0 && publicCategories.length > 0 && <div className="my-2 border-t" />}
            <SideGroup label="公共" categories={publicCategories} activeId={activeId} onJump={jumpTo} />
          </nav>
        </aside>

        <div className="min-w-0">
          <div className="mb-3 flex items-center gap-2">
            <p className="text-xs text-muted-foreground">
              {ordered.length} 个分类 · {linkCount} 个链接
            </p>
            {loggedIn && (
              <div className="ml-auto flex rounded-full bg-muted p-0.5">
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
                    {category.links.map((link) => (
                      <a
                        key={link.id}
                        href={link.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="nav-card group flex min-w-0 items-center gap-2.5 rounded-lg px-2.5"
                      >
                        <AppIcon name={link.name} icon={link.icon} url={link.url} className="size-8 rounded-lg text-sm" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1">
                            <span className="truncate text-sm font-medium">{link.name}</span>
                            {link.ownerId != null && category.ownerId == null && (
                              <Badge variant="outline" className="h-4 px-1 text-[10px]">
                                我的
                              </Badge>
                            )}
                          </span>
                          <span className="block truncate text-[12px] text-muted-foreground">
                            {link.description || hostnameOf(link.url)}
                          </span>
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
          <div style={{ height: `calc(100vh - ${offset}px)` }} aria-hidden />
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
